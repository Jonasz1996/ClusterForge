package httpapi

import (
	"context"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// attentionSince zet bij elke regel sinds wanneer hij er staat (backlog
// 36). Regels die er niet meer zijn, worden vergeten: komt zo'n regel
// terug, dan telt hij opnieuw vanaf nu.
func (s *Server) attentionSince(ctx context.Context, items []gen.AttentionItem) error {
	ids := make([]string, 0, len(items))
	for _, it := range items {
		ids = append(ids, it.Id)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `DELETE FROM attention_seen WHERE NOT (id = ANY($1::text[]))`, ids); err != nil {
		return err
	}
	rows, err := tx.Query(ctx, `INSERT INTO attention_seen (id) SELECT DISTINCT unnest($1::text[])
		ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id
		RETURNING id, first_seen`, ids)
	if err != nil {
		return err
	}
	since := map[string]time.Time{}
	for rows.Next() {
		var id string
		var t time.Time
		if err := rows.Scan(&id, &t); err != nil {
			rows.Close()
			return err
		}
		since[id] = t
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	for i := range items {
		if t, ok := since[items[i].Id]; ok {
			items[i].Since = &t
		}
	}
	return nil
}
