package httpapi

import (
	"context"
	"strings"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/notify"
)

// Backlog 115: per meldingskanaal de laatste aflevering in /metrics.
func TestPromNotify(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	render := func() string {
		m := &promWriter{}
		e.api.promNotify(ctx, m)
		return m.b.String()
	}
	if out := render(); out != "" {
		t.Fatalf("zonder kanalen: %q", out)
	}
	st, err := e.api.notify.Update(ctx, events.System(), nil, notify.DefaultRules,
		[]notify.ChannelInput{{Kind: "webhook", Name: "gsm", URL: "https://hook.example.be/x"}, {Kind: "webhook", Name: "mail", URL: "https://hook.example.be/y"},
			{Kind: "webhook", Name: "stil", URL: "https://hook.example.be/z"}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	a, b := st.Channels[0].ID, st.Channels[1].ID
	if _, err := e.pool.Exec(ctx, `UPDATE notify_settings SET channel_status = $1::jsonb`,
		`{"`+a+`": {"at": "2026-12-01T08:00:00Z", "ok": false, "error": "404", "fails": 4}, "`+b+`": {"at": "2026-12-01T08:00:00Z", "ok": true}}`); err != nil {
		t.Fatal(err)
	}
	out := render()
	for _, want := range []string{
		"# TYPE clusterforge_notify_channel_ok gauge",
		`clusterforge_notify_channel_ok{channel="gsm",kind="webhook"} 0`,
		`clusterforge_notify_channel_ok{channel="mail",kind="webhook"} 1`,
		`clusterforge_notify_channel_failures{channel="gsm",kind="webhook"} 4`,
		`clusterforge_notify_channel_failures{channel="mail",kind="webhook"} 0`,
		`clusterforge_notify_channel_last_timestamp_seconds{channel="gsm",kind="webhook"} 1.796112e+09`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	if strings.Contains(out, "stil") {
		t.Errorf("kanaal zonder aflevering:\n%s", out)
	}
}
