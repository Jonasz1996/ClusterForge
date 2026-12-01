package httpapi

import (
	"context"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/notify"
	"github.com/Jonasz1996/clusterforge/internal/servicedown"
)

// dailyAttention is hoeveel regels van Wat moet ik doen in het
// dagoverzicht staan.
const dailyAttention = 5

// dailyDigest is de inhoud van het dagoverzicht (backlog 19): wat nu plat
// ligt, wat de voorbije 24 uur misging en de eerste regels van Wat moet ik
// doen (zoals iedereen ze ziet, zonder wat per gebruiker verschilt).
func (s *Server) dailyDigest(ctx context.Context) (notify.Daily, error) {
	var d notify.Daily
	now := time.Now()
	down, err := servicedown.List(ctx, s.q, now)
	if err != nil {
		return d, err
	}
	for _, it := range down {
		d.Down = append(d.Down, it.Title)
	}
	since := now.Add(-24 * time.Hour)
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'cluster.status_changed' AND ts >= $1
		AND payload ->> 'to' = 'down'`, since).Scan(&d.WentDown); err != nil {
		return d, err
	}
	failed, err := s.q.CountFailedJobsSince(ctx, since)
	if err != nil {
		return d, err
	}
	d.FailedJobs = int(failed)
	open, err := s.q.CountOpenIncidents(ctx)
	if err != nil {
		return d, err
	}
	d.Incidents = int(open)
	a, err := s.attention(ctx, auth.Principal{})
	if err != nil {
		return d, err
	}
	for _, it := range a.Items {
		if it.Id == "totp-off" {
			continue
		}
		d.AttentionTotal++
		if len(d.Attention) < dailyAttention {
			d.Attention = append(d.Attention, it.Title)
		}
	}
	return d, nil
}
