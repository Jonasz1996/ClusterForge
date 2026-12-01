package httpapi

import (
	"context"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// attentionRemind geeft de rode regels van Wat moet ik doen die al after
// onafgebroken openstaan en nog geen herinnering kregen (backlog 50), en
// zet ze in dezelfde stap op herinnerd. Wat weggezet is, telt niet.
func (s *Server) attentionRemind(ctx context.Context, after time.Duration, repeat bool) ([]string, error) {
	a, err := s.attention(ctx, auth.Principal{})
	if err != nil {
		return nil, err
	}
	var ids []string
	title := map[string]string{}
	for _, it := range a.Items {
		if it.Tone != gen.AttentionItemToneRed || it.Id == "totp-off" {
			continue
		}
		ids = append(ids, it.Id)
		title[it.Id] = it.Title
	}
	done, err := s.remindIDs(ctx, ids, after, repeat)
	if err != nil {
		return nil, err
	}
	var out []string
	for _, id := range ids {
		if done[id] {
			out = append(out, title[id])
		}
	}
	// Backlog 73: in het logboek, zodat het weekrapport ze kan tellen.
	if len(out) > 0 {
		_ = s.ev.Write(ctx, nil, events.Event{Actor: events.System(), SubjectType: "attention", SubjectID: "remind", Action: "attention.reminded",
			Payload: map[string]any{"titles": out, "count": len(out), "hours": int(after.Hours())}})
	}
	return out, nil
}

// remindIDs zet van ids wat al after openstaat en nog geen herinnering
// had op herinnerd, en geeft die terug. Met repeat (backlog 86) telt ook
// een herinnering van meer dan 24 uur geleden als "nog geen".
func (s *Server) remindIDs(ctx context.Context, ids []string, after time.Duration, repeat bool) (map[string]bool, error) {
	done := map[string]bool{}
	if len(ids) == 0 {
		return done, nil
	}
	rows, err := s.pool.Query(ctx, `UPDATE attention_seen SET reminded_at = now()
		WHERE id = ANY($1::text[]) AND first_seen <= now() - $2::interval
		  AND (reminded_at IS NULL OR ($3 AND reminded_at <= now() - interval '24 hours'))
		RETURNING id`, ids, after, repeat)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		done[id] = true
	}
	rows.Close()
	return done, rows.Err()
}
