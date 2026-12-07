package rollout

// Voorcontroles vóór een node toegepast wordt (incident 6/12 op
// clusterforge-02):
//
//   - Een keepalived.conf die een VIP laat verdwijnen, gaat er niet op:
//     Drift herstellen schreef een keepalived.conf zonder de include van
//     conf.d, en bij de reload viel het DB-VIP weg.
//   - Niet toepassen op een node onder hoge load: wachten tot de load
//     zakt (hoogstens LoadWait), anders stopt de taak. De DB-primary krijgt
//     het herstel als allerlaatste (Order).

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/internal/health"
	"github.com/Jonasz1996/clusterforge/internal/jobs"
	"github.com/Jonasz1996/clusterforge/internal/templates"
)

const (
	// LoadPerCPU is de hoogste load1 per CPU waarbij de taak een node nog
	// aanpakt.
	LoadPerCPU = 2.0
	// LoadWait is hoe lang de taak wacht tot de load zakt.
	LoadWait = 5 * time.Minute
)

// confDVIPs zijn de eigen VIP's van de databases van het cluster op deze
// node: ClusterForge zet ze in conf.d.
func (s *Service) confDVIPs(ctx context.Context, clusterID, nodeID uuid.UUID) ([]string, error) {
	rows, err := s.pool.Query(ctx, `SELECT spec -> 'vip' ->> 'address' FROM cluster_components
		WHERE cluster_id = $1 AND coalesce((spec -> 'vip' ->> 'own')::boolean, false)
		  AND spec -> 'vip' -> 'nodes' ? $2::text AND coalesce(spec -> 'vip' ->> 'address', '') <> ''`, clusterID, nodeID.String())
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// dbPrimaries zijn de nodes van het cluster waarop een database de primary
// is (Patroni of een andere PostgreSQL met role primary).
func (s *Service) dbPrimaries(ctx context.Context, clusterID uuid.UUID) (map[uuid.UUID]bool, error) {
	rows, err := s.pool.Query(ctx, `SELECT d.node_id FROM db_servers d JOIN nodes n ON n.id = d.node_id
		WHERE n.cluster_id = $1 AND d.engine = 'postgresql' AND d.role = 'primary' AND d.error_kind = ''`, clusterID)
	if err != nil {
		return nil, err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	out := map[uuid.UUID]bool{}
	for _, id := range ids {
		out[id] = true
	}
	return out, err
}

// vipLoss controleert de keepalived.conf in steps: elk VIP dat de node nu
// heeft of dat ClusterForge in conf.d zet, moet er na de reload nog staan.
func (s *Service) vipLoss(ctx context.Context, st *jobs.Step, p Plan, n *PlanNode, steps []templates.Step) error {
	i := slices.IndexFunc(steps, func(ts templates.Step) bool { return ts.File != nil && ts.File.Path == templates.KeepalivedConf })
	if i < 0 {
		return nil
	}
	confD, err := s.confDVIPs(ctx, p.ClusterID, n.NodeID)
	if err != nil {
		return err
	}
	rt, err := s.q.GetNodeRuntime(ctx, n.NodeID)
	if err != nil {
		return err
	}
	all, err := s.vips(ctx, p.ClusterID)
	if err != nil {
		return err
	}
	check := slices.Clone(confD)
	for _, v := range all {
		if slices.Contains(rt.Addresses, v) && !slices.Contains(check, v) {
			check = append(check, v)
		}
	}
	lost := templates.KeepalivedVIPLoss(steps[i].File.Content, check, confD)
	if len(lost) == 0 {
		if len(confD) > 0 {
			st.Logf("keepalived.conf neemt conf.d op; %s blijft staan", strings.Join(confD, ", "))
		}
		return nil
	}
	var hard []string
	for _, v := range lost {
		if slices.Contains(confD, v) || p.Mode == ModeRemediate {
			hard = append(hard, v)
		}
	}
	if len(hard) == 0 {
		st.Logf("let op: met de nieuwe keepalived.conf staat %s niet meer op %s", strings.Join(lost, ", "), n.Hostname)
		return nil
	}
	return fmt.Errorf("de nieuwe keepalived.conf van %s laat %s verdwijnen bij de reload (geen virtual_ipaddress en geen include van %s); "+
		"er is niets toegepast", n.Hostname, strings.Join(hard, ", "), templates.KeepalivedConfDir)
}

// loadGate wacht tot de load van de node onder LoadPerCPU per CPU zakt.
func (s *Service) loadGate(ctx context.Context, st *jobs.Step, n *PlanNode) error {
	wait := s.LoadWait
	if wait <= 0 {
		wait = LoadWait
	}
	ctx, cancel := context.WithTimeout(ctx, wait)
	defer cancel()
	last := ""
	var load float64
	var cpus int
	every := 2 * time.Second
	if s.Gate != nil && s.Gate.Poll > 0 {
		every = s.Gate.Poll
	}
	err := health.Poll(ctx, every, func(ctx context.Context) (bool, error) {
		err := s.pool.QueryRow(ctx, `SELECT coalesce(s.load1, 0), coalesce((f.facts ->> 'cpus')::int, 1)
			FROM nodes n LEFT JOIN node_status s ON s.node_id = n.id LEFT JOIN node_facts f ON f.node_id = n.id
			WHERE n.id = $1`, n.NodeID).Scan(&load, &cpus)
		if err != nil {
			return false, err
		}
		cpus = max(cpus, 1)
		if load <= LoadPerCPU*float64(cpus) {
			return true, nil
		}
		if msg := fmt.Sprintf("%s heeft load %.1f op %d CPU's; wachten tot die zakt", n.Hostname, load, cpus); msg != last {
			st.Logf("%s", msg)
			_ = st.Flush(ctx)
			last = msg
		}
		return false, nil
	})
	if errors.Is(err, context.DeadlineExceeded) {
		return fmt.Errorf("%s had na %s nog load %.1f op %d CPU's; er is niets toegepast, probeer later opnieuw", n.Hostname, wait, load, cpus)
	}
	return err
}
