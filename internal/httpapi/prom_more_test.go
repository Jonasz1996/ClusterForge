package httpapi

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/internal/zabbixmon"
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

// Backlog 164: lopende loginblokkades in Prometheus.
func TestPromLoginBlocks(t *testing.T) {
	e := newTestEnv(t)
	e.api.loginLimiter = newIPLimiter(time.Millisecond, 1000)
	e.createUser("jonas", "een-lang-wachtwoord", store.UserRoleAdmin)
	ctx := context.Background()
	m := &promWriter{}
	e.api.promLoginBlocks(ctx, m)
	if out := m.b.String(); strings.Contains(out, "clusterforge_clusterforge_") || !strings.Contains(out, "\nclusterforge_login_blocks{by=\"user\"} 0") || !strings.Contains(out, "clusterforge_login_blocked_24h 0") {
		t.Fatalf("leeg: %s", out)
	}
	c := e.client()
	for range auth.GuardUserMax {
		c.login("jonas", "fout-wachtwoord", "")
	}
	m = &promWriter{}
	e.api.promLoginBlocks(ctx, m)
	out := m.b.String()
	for _, want := range []string{`clusterforge_login_blocks{by="user"} 1`, `clusterforge_login_blocks{by="ip"} 0`, "clusterforge_login_blocked_24h 1"} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
}

// Backlog 165: de laatste herstelrepetitie per cluster in Prometheus.
func TestPromBackupVerify(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	var cid string
	if err := e.pool.QueryRow(ctx, `INSERT INTO clusters (slug, name, type, environment) VALUES ('media', 'Media', 'generic', 'prod') RETURNING id`).Scan(&cid); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO test_runs (kind, cluster_id, definition, result, created_at, finished_at) VALUES
		('backup.verify', $1, '{}', 'pass', now() - interval '8 days', now() - interval '8 days'),
		('backup.verify', $1, '{}', 'fail', now() - interval '1 day', now() - interval '1 day'),
		('backup.verify', $1, '{}', NULL, now(), NULL)`, cid); err != nil {
		t.Fatal(err)
	}
	m := &promWriter{}
	e.api.promBackupVerify(ctx, m)
	out := m.b.String()
	if !strings.Contains(out, `clusterforge_backup_verify_ok{cluster="Media",result="fail"} 0`) || strings.Count(out, "clusterforge_backup_verify_last_timestamp_seconds{") != 1 {
		t.Fatalf("%s", out)
	}
}

// Backlog 181: Zabbix in Prometheus.
func TestPromZabbixFrom(t *testing.T) {
	m := &promWriter{}
	promZabbixFrom(m, nil, zabbixmon.State{}, false)
	if m.b.Len() != 0 {
		t.Fatalf("niet ingesteld: %s", m.b.String())
	}
	at := time.Unix(1764547200, 0)
	snap := &zabbixmon.Snapshot{At: at, Counts: zabbixmon.Counts{High: 2, Disaster: 1, Unacked: 3, HostsOK: 7, HostsDown: 1}}
	promZabbixFrom(m, snap, zabbixmon.State{Level: zabbixmon.LevelCritical}, true)
	out := m.b.String()
	for _, want := range []string{`clusterforge_zabbix_level{level="kritiek"} 1`, `clusterforge_zabbix_level{level="normaal"} 0`,
		`clusterforge_zabbix_problems{severity="high"} 2`, `clusterforge_zabbix_problems{severity="disaster"} 1`,
		"clusterforge_zabbix_problems_unacked 3", `clusterforge_zabbix_hosts{state="down"} 1`, "clusterforge_zabbix_updated_timestamp_seconds 1.7645472e+09"} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	checkPromText(t, out)
}
