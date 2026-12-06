package databases

// Replica's van Patroni bewaken en zelf opnieuw opbouwen (incident 6/12,
// akkoord Jonas 7/12 00:12). clusterforge-01 stond op tijdlijn 2 met ~30 GB
// achterstand (de WAL was al weg) en clusterforge-03 op een afgesplitste
// tijdlijn: geen van beide repliceerde nog, dus de database had feitelijk
// geen HA meer, zonder dat iemand het zag.
//
//   - Een replica die niet streamt, niet draait of meer dan PGReplicaLagBytes
//     achterloopt, geeft na PGReplicaAlarmAfter een alarm (eens, tot ze weer
//     gezond is).
//   - Streamt ze PGReplicaReinitAfter lang niet (of zit ze op een oudere
//     tijdlijn dan de leader), dan bouwt ClusterForge haar opnieuw op vanaf
//     de leader: POST /reinitialize op de Patroni van die replica (stand
//     auto). Eén replica tegelijk per cluster, nooit de leader, alleen als er
//     een gezonde leader is, en per node hoogstens eens per
//     PGReplicaReinitCooldown.
//
// De gegevens komen uit db_servers (de status die de agents elke minuut
// sturen), dus er is geen nieuwere agent voor nodig.

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

const (
	PGReplicaLagBytes       = int64(1 << 30)
	PGReplicaAlarmAfter     = 5 * time.Minute
	PGReplicaReinitAfter    = 10 * time.Minute
	PGReplicaReinitCooldown = 6 * time.Hour
	// PGReplicaBusy: zolang een heropbouw jonger is en die replica nog niet
	// gezond, begint ClusterForge in dat cluster geen tweede.
	PGReplicaBusy = 30 * time.Minute
	// pgReplicaFresh: oudere gegevens van een node tellen niet.
	pgReplicaFresh = 3 * time.Minute
)

type pgReplicaState struct {
	mu      sync.Mutex
	nodes   map[uuid.UUID]*pgReplicaTrack
	reinits map[string]pgReinit // per cluster (scope)
}

type pgReplicaTrack struct {
	badSince   time.Time
	alarmed    bool
	lastReinit time.Time
}

type pgReinit struct {
	node uuid.UUID
	at   time.Time
}

// pgMember is één node met Patroni uit db_servers.
type pgMember struct {
	NodeID    uuid.UUID
	Hostname  string
	ClusterID *uuid.UUID
	Cluster   string
	Mode      string
	Fresh     bool
	Patroni   protocol.DBPatroni
}

type pgReplicaAction struct {
	Kind   string // alarm, resolved, reinit
	Member pgMember
	Reason string
}

// replicaProblem zegt wat er mis is met een replica, "" als niets; stuck is
// true als ze niet meer repliceert (en niet alleen achterloopt).
func replicaProblem(m, leader pgMember) (reason string, stuck bool) {
	p := m.Patroni
	switch {
	case p.State != "running" && p.State != "streaming":
		return fmt.Sprintf("Patroni zegt %q in plaats van running", orDash(p.State)), true
	case p.Replication != "" && p.Replication != "streaming":
		return fmt.Sprintf("repliceert niet (%s)", p.Replication), true
	case leader.Patroni.Timeline > 0 && p.Timeline > 0 && p.Timeline < leader.Patroni.Timeline:
		return fmt.Sprintf("staat op tijdlijn %d, de leader %s op %d", p.Timeline, leader.Hostname, leader.Patroni.Timeline), true
	case p.LagBytes != nil && *p.LagBytes > PGReplicaLagBytes:
		return fmt.Sprintf("loopt %d MB achter op %s", *p.LagBytes>>20, leader.Hostname), false
	}
	return "", false
}

// pgReplicaStep beslist per cluster (één scope) wat er moet gebeuren.
func (st *pgReplicaState) step(key string, members []pgMember, now time.Time) []pgReplicaAction {
	if st.nodes == nil {
		st.nodes = map[uuid.UUID]*pgReplicaTrack{}
	}
	if st.reinits == nil {
		st.reinits = map[string]pgReinit{}
	}
	var leaders []pgMember
	for _, m := range members {
		if m.Fresh && m.Patroni.Role == "primary" && m.Patroni.State == "running" {
			leaders = append(leaders, m)
		}
	}
	// Zonder precies één gezonde leader zegt een replica niets; dat is een
	// ander alarm (database_down).
	if len(leaders) != 1 {
		return nil
	}
	leader := leaders[0]
	var acts []pgReplicaAction
	busy := false
	if r, ok := st.reinits[key]; ok && now.Sub(r.at) < PGReplicaBusy {
		busy = true
	}
	for _, m := range members {
		if m.NodeID == leader.NodeID || !m.Fresh || m.Patroni.Role == "primary" {
			continue
		}
		t := st.nodes[m.NodeID]
		if t == nil {
			t = &pgReplicaTrack{}
			st.nodes[m.NodeID] = t
		}
		reason, stuck := replicaProblem(m, leader)
		if reason == "" {
			if t.alarmed {
				acts = append(acts, pgReplicaAction{Kind: "resolved", Member: m, Reason: "repliceert weer van " + leader.Hostname})
			}
			if r, ok := st.reinits[key]; ok && r.node == m.NodeID {
				delete(st.reinits, key)
				busy = false
			}
			t.badSince, t.alarmed = time.Time{}, false
			continue
		}
		if t.badSince.IsZero() {
			t.badSince = now
		}
		bad := now.Sub(t.badSince)
		if bad >= PGReplicaAlarmAfter && !t.alarmed {
			t.alarmed = true
			acts = append(acts, pgReplicaAction{Kind: "alarm", Member: m, Reason: reason})
		}
		if stuck && m.Mode == SelfHealAuto && bad >= PGReplicaReinitAfter && !busy && now.Sub(t.lastReinit) >= PGReplicaReinitCooldown {
			t.lastReinit = now
			st.reinits[key] = pgReinit{node: m.NodeID, at: now}
			busy = true
			acts = append(acts, pgReplicaAction{Kind: "reinit", Member: m,
				Reason: reason + fmt.Sprintf("; al %s, opnieuw opbouwen vanaf %s", bad.Truncate(time.Minute), leader.Hostname)})
		}
	}
	return acts
}

// CheckPGReplicas bekijkt de replica's van elk Patroni-cluster.
func (s *Service) CheckPGReplicas(ctx context.Context) error {
	rows, err := s.pool.Query(ctx, `SELECT n.id, n.hostname, n.cluster_id, coalesce(c.name, ''), coalesce(h.mode, 'auto'),
			d.error_kind = '' AND d.ok_at IS NOT NULL AND d.ok_at > $1, d.status -> 'patroni'
		FROM db_servers d
		JOIN nodes n ON n.id = d.node_id
		LEFT JOIN clusters c ON c.id = n.cluster_id
		LEFT JOIN db_selfheal h ON h.cluster_id = n.cluster_id
		WHERE d.engine = 'postgresql' AND d.status ? 'patroni' AND n.cluster_id IS NOT NULL
		ORDER BY lower(n.hostname)`, s.Now().Add(-pgReplicaFresh))
	if err != nil {
		return err
	}
	members, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (pgMember, error) {
		var m pgMember
		var raw []byte
		if err := r.Scan(&m.NodeID, &m.Hostname, &m.ClusterID, &m.Cluster, &m.Mode, &m.Fresh, &raw); err != nil {
			return m, err
		}
		_ = json.Unmarshal(raw, &m.Patroni)
		return m, nil
	})
	if err != nil {
		return err
	}
	groups := map[string][]pgMember{}
	for _, m := range members {
		if m.Mode == SelfHealOff || m.Patroni.Error != "" || m.Patroni.Scope == "" {
			continue
		}
		key := m.ClusterID.String() + "/" + m.Patroni.Scope
		groups[key] = append(groups[key], m)
	}
	keys := make([]string, 0, len(groups))
	for k := range groups {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	now := s.Now()
	for _, k := range keys {
		s.pgr.mu.Lock()
		acts := s.pgr.step(k, groups[k], now)
		s.pgr.mu.Unlock()
		for _, a := range acts {
			s.pgReplicaDo(ctx, a)
		}
	}
	return nil
}

func (s *Service) pgReplicaDo(ctx context.Context, a pgReplicaAction) {
	m := a.Member
	p := map[string]any{"hostname": m.Hostname, "name": m.Cluster, "reason": a.Reason, "mode": m.Mode}
	if m.Patroni.LagBytes != nil {
		p["lag_bytes"] = *m.Patroni.LagBytes
	}
	switch a.Kind {
	case "alarm":
		s.writeNodeEvent(ctx, m.NodeID, m.ClusterID, "cluster.database_replica_alarm", p)
	case "resolved":
		s.writeNodeEvent(ctx, m.NodeID, m.ClusterID, "cluster.database_replica_resolved", p)
	case "reinit":
		timeout := protocol.DBPatroniTimeout + s.Timeout
		cctx, cancel := context.WithTimeout(ctx, timeout)
		res, err := s.bus.DB(cctx, m.NodeID, protocol.DBRequest{ID: uuid.NewString(), Op: protocol.DBPatroniOp, Engine: protocol.DBPostgreSQL,
			Deadline: time.Now().Add(timeout), Patroni: &protocol.DBPatroniRequest{Action: protocol.DBPatroniReinit}})
		cancel()
		switch {
		case err != nil:
			p["error"] = err.Error()
		case res.Error != "":
			p["error"] = res.Error
		}
		s.writeNodeEvent(ctx, m.NodeID, m.ClusterID, "cluster.database_replica_reinit", p)
	}
}
