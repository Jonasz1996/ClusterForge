package httpapi

import (
	"context"
	"strings"
	"testing"
)

// Backlog 163: het doorsturen naar syslog in Prometheus.
func TestPromSyslog(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	m := &promWriter{}
	e.api.promSyslog(ctx, m)
	if out := m.b.String(); !strings.Contains(out, "clusterforge_syslog_forward_enabled 0") || strings.Contains(out, "forward_ok") {
		t.Fatalf("uit: %s", out)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE syslog_forward SET enabled = true, address = 'siem:6514', sent_total = 42,
		failing_since = now() - interval '20 minutes', last_error = 'verbinding geweigerd'`); err != nil {
		t.Fatal(err)
	}
	m = &promWriter{}
	e.api.promSyslog(ctx, m)
	out := m.b.String()
	for _, want := range []string{"clusterforge_syslog_forward_enabled 1", "clusterforge_syslog_forward_ok 0",
		"clusterforge_syslog_forward_sent_total 42", "clusterforge_syslog_forward_failing_since_timestamp_seconds ", "clusterforge_syslog_forward_behind "} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}
