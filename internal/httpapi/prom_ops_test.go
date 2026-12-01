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

// Backlog 139: bezetting en dagen tot vol per schijf.
func TestPromCapacity(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	// Groeit 1 GiB per dag, 10 van 100 GiB vrij: vol over 10 dagen. De
	// tweede groeit niet.
	if _, err := e.pool.Exec(ctx, `INSERT INTO capacity_history (kind, key, day, label, location, used_bytes, size_bytes)
		SELECT 'node', 'db-01:/', current_date - d, '/', 'db-01', (90 - d)::bigint << 30, 100::bigint << 30 FROM generate_series(0, 9) d
		UNION ALL SELECT 'node', 'db-01:/var', current_date - d, '/var', 'db-01', 5::bigint << 30, 100::bigint << 30 FROM generate_series(0, 9) d`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promCapacity(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		`clusterforge_capacity_used_ratio{kind="node",location="db-01",name="/"} 0.9`,
		`clusterforge_capacity_used_ratio{kind="node",location="db-01",name="/var"} 0.05`,
		`clusterforge_capacity_days_left{kind="node",location="db-01",name="/"} 10`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	if strings.Contains(out, `days_left{kind="node",location="db-01",name="/var"}`) {
		t.Errorf("zonder groei:\n%s", out)
	}
}

// Backlog 140: slijtage per SSD.
func TestPromDiskWear(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	var id string
	if err := e.pool.QueryRow(ctx, `INSERT INTO nodes (hostname) VALUES ('i9') RETURNING id`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO disk_wear (node_id, disk_key, devpath, model, health, used_pct, read_at) VALUES
		($1, 'a', '/dev/nvme0n1', 'Samsung 980', 'PASSED', 72, now()), ($1, 'c', '/dev/sdc', 'WD Red', 'FAILED', NULL, now())`, id); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO disk_wear_history (node_id, disk_key, day, used_pct) VALUES ($1, 'a', current_date - 30, 69), ($1, 'a', current_date, 72)`, id); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promDiskWear(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		`clusterforge_disk_smart_ok{device="/dev/nvme0n1",model="Samsung 980",node="i9"} 1`,
		`clusterforge_disk_smart_ok{device="/dev/sdc",model="WD Red",node="i9"} 0`,
		`clusterforge_disk_wear_used_ratio{device="/dev/nvme0n1",model="Samsung 980",node="i9"} 0.72`,
		`clusterforge_disk_wear_days_left{device="/dev/nvme0n1",model="Samsung 980",node="i9"} `,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	if strings.Contains(out, `wear_used_ratio{device="/dev/sdc"`) {
		t.Errorf("zonder SMART-waarde:\n%s", out)
	}
}
