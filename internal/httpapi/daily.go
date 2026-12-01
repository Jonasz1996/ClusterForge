package httpapi

import (
	"context"
	"slices"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/capacity"
	"github.com/Jonasz1996/clusterforge/internal/certs"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/notify"
	"github.com/Jonasz1996/clusterforge/internal/servicedown"
)

// dailyAttention is hoeveel regels van Wat moet ik doen in het
// dagoverzicht staan.
const dailyAttention = 5

// dailyOldest is hoeveel van de langst openstaande regels erin staan, en
// dailyOldAfter hoe lang een regel minstens open moet staan (backlog 49).
const (
	dailyOldest   = 3
	dailyOldAfter = 24 * time.Hour
)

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
	d.Oldest = dailyOldestOf(a.Items, now)
	d.Week = s.dailyWeek(ctx, now)
	return d, nil
}

// dailyWeek zegt wat binnen een week vol zit (schijven, geheugen, CPU) en
// welke certificaten binnen een week verlopen (backlog 56). Wat niet te
// lezen is, valt weg; het dagoverzicht gaat hoe dan ook.
func (s *Server) dailyWeek(ctx context.Context, now time.Time) []string {
	var out []string
	if s.capacity != nil {
		if items, _, err := s.capacity.List(ctx); err == nil {
			var full []string
			for _, it := range items {
				if it.DaysLeft != nil && *it.DaysLeft <= 7 {
					full = append(full, it.Label+" ("+capacity.DaysText(*it.DaysLeft)+")")
				}
			}
			if len(full) > 0 {
				out = append(out, "vol: "+names(full))
			}
		} else {
			s.log.WarnContext(ctx, "dagoverzicht: capaciteit", "err", err)
		}
	}
	if src, err := certs.Read(ctx, s.q, s.publish); err == nil {
		var soon []string
		for _, it := range certs.Build(src, now).Items {
			if it.Status == certs.StatusUrgent {
				soon = append(soon, it.Name+" ("+plural(max(it.Days, 0), "dag", "dagen")+")")
			}
		}
		if len(soon) > 0 {
			out = append(out, "certificaat verloopt: "+names(soon))
		}
	} else {
		s.log.WarnContext(ctx, "dagoverzicht: certificaten", "err", err)
	}
	return out
}

// dailyOldestOf kiest de regels die al minstens dailyOldAfter openstaan,
// oudste eerst, hoogstens dailyOldest.
func dailyOldestOf(items []gen.AttentionItem, now time.Time) []notify.DailyOld {
	var out []notify.DailyOld
	for _, it := range items {
		if it.Since == nil || it.Id == "totp-off" || now.Sub(*it.Since) < dailyOldAfter {
			continue
		}
		out = append(out, notify.DailyOld{Title: it.Title, Since: *it.Since})
	}
	slices.SortStableFunc(out, func(a, b notify.DailyOld) int { return a.Since.Compare(b.Since) })
	if len(out) > dailyOldest {
		out = out[:dailyOldest]
	}
	return out
}
