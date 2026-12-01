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
