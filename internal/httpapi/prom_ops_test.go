package httpapi

import (
	"context"
	"strings"
	"testing"
)

// Backlog 131: open incidenten per ernst, zonder failovertests.
func TestPromIncidents(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `INSERT INTO incidents (title, severity, status, started_at, detected_at, caused_by_test) VALUES
		('a', 'critical', 'open', now(), now(), false), ('b', 'high', 'open', now(), now(), false), ('c', 'high', 'open', now(), now(), false),
		('d', 'critical', 'open', now(), now(), true)`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promIncidents(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		"# TYPE clusterforge_incidents_open gauge",
		`clusterforge_incidents_open{severity="critical"} 1`,
		`clusterforge_incidents_open{severity="high"} 2`,
		`clusterforge_incidents_open{severity="low"} 0`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}

// Backlog 132: taken per stand, en wat de voorbije 24 uur afliep.
func TestPromJobs(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	// Zonder runner blijft de taak in de wachtrij staan.
	e.stopRunner()
	if _, err := e.pool.Exec(ctx, `INSERT INTO jobs (kind, title, status, finished_at) VALUES
		('x', 'a', 'failed', now()), ('x', 'oud', 'failed', now() - interval '2 days'), ('x', 'b', 'succeeded', now()),
		('x', 'c', 'succeeded', now() - interval '1 hour'), ('x', 'd', 'queued', NULL), ('x', 'e', 'running', NULL)`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promJobs(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		`clusterforge_jobs{status="queued"} 1`,
		`clusterforge_jobs{status="running"} 1`,
		`clusterforge_jobs_finished_24h{status="failed"} 1`,
		`clusterforge_jobs_finished_24h{status="succeeded"} 2`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}

// Backlog 133: seconden tot een sleutel verloopt.
func TestPromTokenExpiry(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `INSERT INTO api_tokens (name, token_hash, prefix, expires_at) VALUES
		('homepage', '\x01', 'a', now() + interval '2 days'), ('altijd', '\x02', 'b', NULL), ('weg', '\x03', 'c', now() - interval '1 day')`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO security_import_tokens (name, token_hash, expires_at) VALUES ('pentest', '\x04', now() + interval '1 hour')`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promTokenExpiry(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		"# TYPE clusterforge_api_token_expiry_seconds gauge",
		`clusterforge_api_token_expiry_seconds{kind="api",token="homepage"} 17279`,
		`clusterforge_api_token_expiry_seconds{kind="api",token="weg"} -8640`,
		`clusterforge_api_token_expiry_seconds{kind="import",token="pentest"} 359`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	if strings.Contains(out, "altijd") {
		t.Errorf("zonder vervaldatum:\n%s", out)
	}
}
