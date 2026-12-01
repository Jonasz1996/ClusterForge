package httpapi

import (
	"context"
	"strings"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/events"
)

// Backlog 200: een soort melding die meer dan 50 keer per dag kwam.
func TestNotifyNoiseAttention(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if items := e.api.notifyNoiseAttention(ctx); len(items) != 0 {
		t.Fatalf("zonder meldingen: %+v", items)
	}
	log := func(event string, n int, ago string) {
		t.Helper()
		if _, err := e.pool.Exec(ctx, `INSERT INTO notify_log (ts, event, level, title, key, outcome)
			SELECT now() - $3::interval, $1, 'warning', 't', 'k', 'repeat' FROM generate_series(1, $2)`, event, n, ago); err != nil {
			t.Fatal(err)
		}
	}
	log("job.failed", 51, "1 hour")
	log("vip.flapping", 50, "1 hour")
	log("backup.failed", 80, "2 days")
	log("service.down", 90, "1 hour")
	items := e.api.notifyNoiseAttention(ctx)
	if len(items) != 1 || items[0].Count != 1 || !strings.Contains(items[0].Detail, "(51)") || items[0].Href != "/instellingen#meldingen" {
		t.Fatalf("ruis: %+v", items)
	}
	// Gedempt telt niet meer.
	if err := e.api.notify.SetMuted(ctx, events.System(), "job.failed", true, 24); err != nil {
		t.Fatal(err)
	}
	if items := e.api.notifyNoiseAttention(ctx); len(items) != 0 {
		t.Fatalf("gedempt: %+v", items)
	}
}
