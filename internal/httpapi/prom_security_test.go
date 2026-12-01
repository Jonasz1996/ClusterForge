package httpapi

import (
	"context"
	"strings"
	"testing"
)

// Backlog 138: logins van 24 uur per uitkomst.
func TestPromLogins(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	// De login van adminClient telt mee: 1 gelukt, 1 eerste adres.
	if _, err := e.pool.Exec(ctx, `INSERT INTO events (ts, actor_type, subject_type, subject_id, action, payload) VALUES
		(now(), 'system', 'user', 'x', 'auth.login', '{}'), (now(), 'system', 'user', 'x', 'auth.login', '{}'),
		(now() - interval '2 days', 'system', 'user', 'x', 'auth.login', '{}'),
		(now(), 'system', 'user', 'x', 'auth.login_failed', '{}'),
		(now(), 'system', 'user', 'x', 'auth.login_new_ip', '{"first": true}'),
		(now(), 'system', 'user', 'x', 'auth.login_new_ip', '{"first": false}')`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promLogins(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		"# TYPE clusterforge_logins_24h gauge",
		`clusterforge_logins_24h{outcome="success"} 3`,
		`clusterforge_logins_24h{outcome="failed"} 1`,
		`clusterforge_logins_24h{outcome="new_ip"} 1`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}
