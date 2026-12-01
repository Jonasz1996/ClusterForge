package rollout

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/jobs"
	"github.com/Jonasz1996/clusterforge/internal/noderun"
)

// Snapshot vóór Toepassen (Jonas 1/12, backlog 270): voor ClusterForge een
// bestaande node van een recept wijzigt, neemt het een snapshot van zijn gast
// in Proxmox, net als bij een update met snapshot (backlog 3). Zo kan elke
// wijziging van een recept terug, ook een nieuwe versie die het recept zelf
// bouwt. De snapshot staat bij Updates → Snapshots, met terugzetten en
// verwijderen; ClusterForge ruimt hem nooit vanzelf op.

// Snapshotter neemt de snapshot van de gast achter een node; ok is false als
// de node geen gekoppelde Proxmox-gast heeft. pvehost.UpdateSnapshots doet
// het echte werk.
type Snapshotter interface {
	Take(ctx context.Context, log noderun.Log, nodeID, jobID uuid.UUID, name string) (id uuid.UUID, ok bool, err error)
}

// snapshotName volgt updates.SnapshotName, zodat de lijst één soort naam
// toont; een nieuwe poging krijgt een nieuwe naam.
func snapshotName(t time.Time) string { return "cfupd" + t.UTC().Format("20060102T1504") }

// snapshotBefore neemt de snapshot van een node vóór Toepassen. Een node
// zonder gast gaat door zonder. Mislukt de snapshot (bv. een opslag of een
// bind mount die geen snapshots kan), dan staat dat luid in de stap en gaat
// Toepassen toch door: anders zou zo'n cluster nooit meer een wijziging
// krijgen. Recepten met een eigen back-up vóór een nieuwe versie (cssthema)
// hebben die dan nog.
func (s *Service) snapshotBefore(ctx context.Context, j *jobs.Job, clusterID uuid.UUID, n *PlanNode) error {
	if s.Snaps == nil || n.NodeID == uuid.Nil {
		return nil
	}
	// Per cluster uit te zetten (backlog 278); zonder antwoord: wel.
	on := true
	if err := s.pool.QueryRow(ctx, `SELECT apply_snapshot FROM clusters WHERE id = $1`, clusterID).Scan(&on); err == nil && !on {
		return nil
	}
	return j.Step(ctx, "Snapshot van "+n.Hostname+" vooraf", func(ctx context.Context, st *jobs.Step) error {
		_, ok, err := s.Snaps.Take(ctx, st, n.NodeID, j.ID, snapshotName(time.Now()))
		switch {
		case err != nil:
			st.Logf("GEEN snapshot van %s: %v. Toepassen gaat door zonder; neem zo nodig zelf een back-up in Proxmox.", n.Hostname, err)
			// Backlog 281: zichtbaar in /metrics (clusterforge_apply_snapshot_failed_24h).
			_ = s.ev.Write(ctx, nil, events.Event{
				Actor: events.System(), SubjectType: "node", SubjectID: n.NodeID.String(), ClusterID: &clusterID,
				Action: "cluster.apply_snapshot_failed", Payload: map[string]any{"node": n.Hostname, "job_id": j.ID.String(), "error": err.Error()},
			})
		case !ok:
			st.Logf("%s is niet gekoppeld aan een gast in Proxmox; Toepassen gaat door zonder snapshot.", n.Hostname)
		default:
			st.Logf("Snapshot genomen; terugzetten kan bij Updates → Snapshots.")
		}
		return nil
	})
}
