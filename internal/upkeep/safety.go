package upkeep

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/internal/diskwatch"
	"github.com/Jonasz1996/clusterforge/internal/events"
)

// Het vangnet voor volle schijven. Los van het venster en van het beleid:
// boven CleanupPct ruimt de agent meteen op (met het beleid van zijn cluster
// als dat aan staat, anders alleen het veilige opruimen van SafetyPolicy),
// boven AlarmPct komt er een melding (Instellingen → Meldingen, zoals ntfy)
// met de grootste groeier. Aanleiding: op Docker-trippel1 schreef
// libretranslate 1024 core dumps (44 GB) in /app.

// Safety zijn de drempels van het vangnet.
type Safety struct {
	Enabled    bool       `json:"enabled"`
	CleanupPct int        `json:"cleanup_pct"`
	AlarmPct   int        `json:"alarm_pct"`
	AlarmHours int        `json:"alarm_hours"`
	UpdatedBy  *string    `json:"updated_by,omitempty"`
	UpdatedAt  *time.Time `json:"updated_at,omitempty"`
}

// DefaultSafety: opruimen vanaf 85 %, alarm vanaf 90 %, hoogstens om de 6 uur.
var DefaultSafety = Safety{Enabled: true, CleanupPct: 85, AlarmPct: 90, AlarmHours: 6}

func alarmScope(node uuid.UUID) string { return "alarm:" + node.String() }

// AlarmWait is hoe lang het alarm wacht op een spoedbeurt die nog loopt.
const AlarmWait = time.Hour

// Safety leest het vangnet.
func (s *Service) Safety(ctx context.Context) (Safety, error) {
	st := DefaultSafety
	var at time.Time
	err := s.pool.QueryRow(ctx, `SELECT v.enabled, v.cleanup_pct, v.alarm_pct, v.alarm_hours, u.username, v.updated_at
		FROM upkeep_safety v LEFT JOIN users u ON u.id = v.updated_by`).Scan(&st.Enabled, &st.CleanupPct, &st.AlarmPct, &st.AlarmHours, &st.UpdatedBy, &at)
	if errors.Is(err, pgx.ErrNoRows) {
		return DefaultSafety, nil
	}
	if err != nil {
		return st, err
	}
	if st.UpdatedBy != nil {
		st.UpdatedAt = &at
	}
	return st, nil
}

// Check controleert de drempels.
func (st Safety) Check() error {
	switch {
	case st.CleanupPct < 50 || st.CleanupPct > 98:
		return &FieldError{"opruimen vanaf: tussen 50 en 98 %"}
	case st.AlarmPct <= st.CleanupPct || st.AlarmPct > 99:
		return &FieldError{"het alarm moet hoger liggen dan het opruimen, en hoogstens 99 %"}
	case st.AlarmHours < 1 || st.AlarmHours > 72:
		return &FieldError{"een nieuw alarm voor dezelfde node: na 1 tot 72 uur"}
	}
	return nil
}

// SetSafety bewaart het vangnet.
func (s *Service) SetSafety(ctx context.Context, actor events.Actor, userID *uuid.UUID, in Safety) (Safety, error) {
	if err := in.Check(); err != nil {
		return Safety{}, err
	}
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `INSERT INTO upkeep_safety (id, enabled, cleanup_pct, alarm_pct, alarm_hours, updated_by, updated_at)
			VALUES (true, $1, $2, $3, $4, $5, now())
			ON CONFLICT (id) DO UPDATE SET enabled = $1, cleanup_pct = $2, alarm_pct = $3, alarm_hours = $4, updated_by = $5, updated_at = now()`,
			in.Enabled, in.CleanupPct, in.AlarmPct, in.AlarmHours, userID); err != nil {
			return err
		}
		if s.ev == nil {
			return nil
		}
		return s.ev.Write(ctx, s.q.WithTx(tx), events.Event{Actor: actor, SubjectType: "settings", SubjectID: "upkeep-safety", Action: "settings.upkeep_safety",
			Payload: map[string]any{"enabled": in.Enabled, "cleanup_pct": in.CleanupPct, "alarm_pct": in.AlarmPct, "alarm_hours": in.AlarmHours}})
	})
	if err != nil {
		return Safety{}, err
	}
	return s.Safety(ctx)
}

// safetyNet doet het vangnet voor elke actieve node: opruimen en alarm.
func (s *Service) safetyNet(ctx context.Context, now time.Time, scopes []Scope) error {
	if s.Disk == nil {
		return nil
	}
	nodes, err := s.Disk(ctx)
	if err != nil {
		return err
	}
	st, err := s.Safety(ctx)
	if err != nil {
		return err
	}
	runs, err := s.lastRuns(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, d := range nodes {
		if !d.Online || d.Ignored || d.Mount == "" || d.Ratio <= 0 {
			continue
		}
		pct := int(math.Floor(d.Ratio * 100))
		sc, i := scopeOf(scopes, d.NodeID)
		if i < 0 {
			continue
		}
		pol := sc.Effective
		byPolicy := pol.Enabled && pol.Urgent && pol.diskAnything() && d.Level == diskwatch.LevelCrit
		bySafety := st.Enabled && pct >= st.CleanupPct
		if (byPolicy || bySafety) && !recent(runs, urgentScope(d.NodeID), now, UrgentEvery) {
			if !pol.Enabled || !pol.diskAnything() {
				pol = SafetyPolicy()
			}
			sc.Effective = pol
			id, err := s.start(ctx, events.System(), sc, sc.Nodes[i:i+1], ModeUrgent, true)
			var ce *ConflictError
			switch {
			case errors.As(err, &ce):
				// Het cluster is bezig: de volgende minuut opnieuw.
			case err != nil:
				errs = append(errs, fmt.Errorf("%s: %w", d.Hostname, err))
			default:
				s.log.Info("spoedonderhoud gestart: schijf vol", "node", d.Hostname, "pct", pct, "job", id)
				note := fmt.Sprintf("schijf %d %% vol (vangnet vanaf %d %%)", pct, st.CleanupPct)
				if !bySafety {
					note = fmt.Sprintf("schijf %d %% vol", pct)
				}
				errs = append(errs, s.record(ctx, urgentScope(d.NodeID), now, &id, note))
				runs[urgentScope(d.NodeID)] = LastRun{StartedAt: now, JobID: &id}
			}
		}
		if st.Enabled && pct >= st.AlarmPct && !recent(runs, alarmScope(d.NodeID), now, time.Duration(st.AlarmHours)*time.Hour) {
			// Eerst de spoedbeurt laten afwerken: die meet ook wat er groeit.
			if r, ok := runs[urgentScope(d.NodeID)]; ok && now.Sub(r.StartedAt) < AlarmWait && r.JobID != nil && s.jobBusy(ctx, *r.JobID) {
				continue
			}
			errs = append(errs, s.alarm(ctx, now, d, pct, sc.ClusterID, runs))
		}
	}
	return errors.Join(errs...)
}

func scopeOf(scopes []Scope, node uuid.UUID) (Scope, int) {
	for _, sc := range scopes {
		if sc.Kind == KindEnv {
			continue
		}
		if i := slices.IndexFunc(sc.Nodes, func(n PlanNode) bool { return n.NodeID == node }); i >= 0 {
			return sc, i
		}
	}
	return Scope{}, -1
}

func recent(runs map[string]LastRun, key string, now time.Time, every time.Duration) bool {
	r, ok := runs[key]
	return ok && now.Sub(r.StartedAt) < every
}

func (s *Service) jobBusy(ctx context.Context, id uuid.UUID) bool {
	var st string
	if err := s.pool.QueryRow(ctx, `SELECT status::text FROM jobs WHERE id = $1`, id).Scan(&st); err != nil {
		return false
	}
	return st == "queued" || st == "running"
}

// measurements geeft de laatste twee metingen van een node.
func (s *Service) measurements(ctx context.Context, node uuid.UUID) ([]Measurement, error) {
	rows, err := s.pool.Query(ctx, `SELECT at, result FROM upkeep_results WHERE node_id = $1 AND mode <> 'preview'
		AND jsonb_array_length(coalesce(result->'dirs', '[]'::jsonb)) > 0 ORDER BY at DESC LIMIT 2`, node)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Measurement
	for rows.Next() {
		var m Measurement
		var raw []byte
		if err := rows.Scan(&m.At, &raw); err != nil {
			return nil, err
		}
		if json.Unmarshal(raw, &m.Result) == nil {
			out = append(out, m)
		}
	}
	return out, rows.Err()
}

// AlarmText maakt de tekst van het alarm.
func AlarmText(host string, pct int, mount string, g *Grower, freed *int64, loc *time.Location) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Schijf van %s is %d %% vol (%s).", host, pct, mount)
	if freed != nil {
		fmt.Fprintf(&b, " De spoedbeurt maakte %s vrij, maar dat was niet genoeg.", diskwatch.Human(*freed))
	}
	switch {
	case g == nil:
		b.WriteString(" Geen groeier gevonden; kijk bij Nodes → Schijf.")
	case g.Since != nil:
		what := "map " + g.Name
		if g.Kind == "container" {
			what = "container " + g.Name + " (schrijflaag, bv. core dumps of logs in de container)"
		}
		fmt.Fprintf(&b, " Grootste groeier: %s, +%s sinds %s (nu %s).", what, diskwatch.Human(g.Delta),
			g.Since.In(loc).Format("02/01 15:04"), diskwatch.Human(g.Bytes))
	default:
		what := "map " + g.Name
		if g.Kind == "container" {
			what = "container " + g.Name
		}
		fmt.Fprintf(&b, " Grootste: %s met %s (nog geen eerdere meting om groei te vergelijken).", what, diskwatch.Human(g.Bytes))
	}
	return b.String()
}

// alarm schrijft het event node.disk_alarm; de meldingen sturen het door.
func (s *Service) alarm(ctx context.Context, now time.Time, d diskwatch.Node, pct int, cluster *uuid.UUID, runs map[string]LastRun) error {
	ms, err := s.measurements(ctx, d.NodeID)
	if err != nil {
		return err
	}
	var g *Grower
	var freed *int64
	if len(ms) > 0 {
		var prev *Measurement
		if len(ms) > 1 {
			prev = &ms[1]
		}
		if x, ok := Biggest(ms[0], prev); ok {
			g = &x
		}
		if r, ok := runs[urgentScope(d.NodeID)]; ok && now.Sub(r.StartedAt) < 2*AlarmWait && !ms[0].At.Before(r.StartedAt) {
			f := ms[0].Result.Freed
			freed = &f
		}
	}
	text := AlarmText(d.Hostname, pct, d.Mount, g, freed, time.Local)
	if err := s.record(ctx, alarmScope(d.NodeID), now, nil, fmt.Sprintf("alarm bij %d %%", pct)); err != nil {
		return err
	}
	runs[alarmScope(d.NodeID)] = LastRun{StartedAt: now}
	s.log.Warn("schijf bijna vol: alarm", "node", d.Hostname, "pct", pct)
	if s.ev == nil {
		return nil
	}
	payload := map[string]any{"hostname": d.Hostname, "pct": pct, "mount": d.Mount, "summary": text}
	if g != nil {
		payload["grower"] = g
	}
	if freed != nil {
		payload["freed"] = *freed
	}
	return s.ev.Write(ctx, nil, events.Event{Actor: events.System(), SubjectType: "node", SubjectID: d.NodeID.String(), ClusterID: cluster,
		Action: "node.disk_alarm", Payload: payload})
}
