package httpapi

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
)

// Backlog 98: aanvragen per token per dag, en het gebruik in het weekrapport.
func TestTokenUsageWeek(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	var live uuid.UUID
	if err := e.pool.QueryRow(ctx, `INSERT INTO api_tokens (name, token_hash, prefix) VALUES ('homepage', '\\x01', 'a') RETURNING id`).Scan(&live); err != nil {
		t.Fatal(err)
	}
	gone := uuid.New()
	u := newTokenUsage()
	now := time.Now()
	for i := range 5 {
		if err := u.hit(ctx, e.pool, live, now.Add(time.Duration(i)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	// Eén keer weggeschreven (de eerste), vier wachten op de volgende minuut.
	if err := u.hit(ctx, e.pool, live, now.Add(2*time.Minute)); err != nil {
		t.Fatal(err)
	}
	var n int64
	if err := e.pool.QueryRow(ctx, `SELECT requests FROM api_token_usage WHERE token_id = $1`, live).Scan(&n); err != nil || n != 6 {
		t.Fatalf("weggeschreven: %d %v", n, err)
	}
	if err := u.hit(ctx, e.pool, gone, now); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO events (actor_type, subject_type, subject_id, action, payload) VALUES
		('system', 'api_token', $1, 'api_token.new_ip', '{}'), ('system', 'api_token', $1, 'api_token.rate_limited', '{}'),
		('system', 'api_token', $1, 'api_token.rate_limited', '{}')`, live.String()); err != nil {
		t.Fatal(err)
	}
	var out weekReportOut
	from := now.Add(-24 * time.Hour)
	if err := e.api.weekReportAPI(ctx, from, now.Add(time.Hour), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.API) != 2 || out.API[0].Name != "homepage" || out.API[0].Requests != 6 || out.API[0].NewIPs != 1 || out.API[0].LimitedHours != 2 ||
		!out.API[1].Revoked || out.API[1].Name != "ingetrokken token" || out.API[1].Requests != 1 {
		t.Fatalf("%+v", out.API)
	}
	// Een andere week: niets.
	out.API = nil
	if err := e.api.weekReportAPI(ctx, from.AddDate(0, 0, -14), from.AddDate(0, 0, -7), &out); err != nil || len(out.API) != 0 {
		t.Fatalf("andere week: %+v %v", out.API, err)
	}
}

// Backlog 102: bij het stoppen wordt weggeschreven wat nog wacht.
func TestTokenUsageFlush(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	id := uuid.New()
	now := time.Now()
	e.api.tokenUsage = newTokenUsage()
	for i := range 4 {
		if err := e.api.tokenUsage.hit(ctx, e.pool, id, now.Add(time.Duration(i)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	if err := e.api.Flush(ctx); err != nil {
		t.Fatal(err)
	}
	var n int64
	if err := e.pool.QueryRow(ctx, `SELECT requests FROM api_token_usage WHERE token_id = $1`, id).Scan(&n); err != nil || n != 4 {
		t.Fatalf("na flush: %d %v", n, err)
	}
	// Twee keer na elkaar: niets dubbel.
	if err := e.api.Flush(ctx); err != nil {
		t.Fatal(err)
	}
	_ = e.pool.QueryRow(ctx, `SELECT requests FROM api_token_usage WHERE token_id = $1`, id).Scan(&n)
	if n != 4 {
		t.Fatalf("dubbel: %d", n)
	}
}
