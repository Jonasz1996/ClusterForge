package httpapi

import (
	"context"
	"strings"
	"testing"
)

// Backlog 149: open bevindingen per ernst.
func TestPromSecurity(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `INSERT INTO security_findings (kind, subject, key, severity, title, status) VALUES
		('port', 'ip:10.0.0.1', 'a', 'kritiek', 'Telnet open', 'open'),
		('port', 'ip:10.0.0.1', 'b', 'hoog', 'SMB open', 'open'),
		('port', 'ip:10.0.0.1', 'c', 'hoog', 'RDP open', 'aanvaard'),
		('port', 'ip:10.0.0.1', 'd', 'kritiek', 'Oud', 'opgelost')`); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promSecurity(ctx, m)
	out := m.b.String()
	for _, want := range []string{
		`clusterforge_security_findings_open{severity="kritiek"} 1`,
		`clusterforge_security_findings_open{severity="hoog"} 1`,
		`clusterforge_security_findings_open{severity="laag"} 0`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}
