package httpapi

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// tokenUsage telt de aanvragen per API-token (backlog 98) en schrijft ze
// hoogstens één keer per minuut per token weg, opgeteld per dag. Wat in de
// laatste minuut binnenkwam, schrijft Flush weg als de server stopt.
type tokenUsage struct {
	mu      sync.Mutex
	pending map[uuid.UUID]int64
	flushed map[uuid.UUID]time.Time
	every   time.Duration
	// total sinds de start van de server, voor /metrics (backlog 103).
	total map[uuid.UUID]int64
}

func newTokenUsage() *tokenUsage {
	return &tokenUsage{pending: map[uuid.UUID]int64{}, flushed: map[uuid.UUID]time.Time{}, every: time.Minute, total: map[uuid.UUID]int64{}}
}

// hit telt één aanvraag en schrijft weg als de vorige keer lang genoeg
// geleden is.
func (u *tokenUsage) hit(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID, now time.Time) error {
	u.mu.Lock()
	u.pending[id]++
	u.total[id]++
	if now.Sub(u.flushed[id]) < u.every {
		u.mu.Unlock()
		return nil
	}
	n := u.pending[id]
	delete(u.pending, id)
	u.flushed[id] = now
	u.mu.Unlock()
	err := writeUsage(ctx, pool, id, n)
	if err != nil {
		// Niet verloren: de volgende keer opnieuw proberen.
		u.mu.Lock()
		u.pending[id] += n
		u.mu.Unlock()
	}
	return err
}

func writeUsage(ctx context.Context, pool *pgxpool.Pool, id uuid.UUID, n int64) error {
	_, err := pool.Exec(ctx, `INSERT INTO api_token_usage (token_id, day, requests) VALUES ($1, current_date, $2)
		ON CONFLICT (token_id, day) DO UPDATE SET requests = api_token_usage.requests + EXCLUDED.requests`, id, n)
	return err
}

// flush schrijft alles weg wat nog wacht (backlog 102), bij het stoppen
// van de server.
func (u *tokenUsage) flush(ctx context.Context, pool *pgxpool.Pool) error {
	u.mu.Lock()
	pending := u.pending
	u.pending = map[uuid.UUID]int64{}
	u.mu.Unlock()
	var first error
	for id, n := range pending {
		if err := writeUsage(ctx, pool, id, n); err != nil && first == nil {
			first = err
		}
	}
	return first
}

// totals is per token het aantal aanvragen sinds de start van de server.
func (u *tokenUsage) totals() map[uuid.UUID]int64 {
	u.mu.Lock()
	defer u.mu.Unlock()
	out := make(map[uuid.UUID]int64, len(u.total))
	for k, v := range u.total {
		out[k] = v
	}
	return out
}
