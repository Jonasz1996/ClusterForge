package httpapi

import (
	"context"
	"strings"
	"testing"
	"time"
)

// Backlog 178: syslog dat faalt in het dagoverzicht.
func TestDailyMonitoring(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	now := time.Now()
	if got := e.api.dailyMonitoring(ctx, now); len(got) != 0 {
		t.Fatalf("leeg: %v", got)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE syslog_forward SET enabled = true, address = 'siem:6514', failing_since = now() - interval '3 hours 5 minutes'`); err != nil {
		t.Fatal(err)
	}
	got := strings.Join(e.api.dailyMonitoring(ctx, now), "\n")
	if !strings.Contains(got, "syslog: doorsturen naar siem:6514 faalt al 3 uur") {
		t.Fatalf("%q", got)
	}
}

func TestDailyDuration(t *testing.T) {
	for d, want := range map[time.Duration]string{
		10 * time.Second: "1 minuut", 40 * time.Minute: "40 minuten", 3 * time.Hour: "3 uur", 72 * time.Hour: "3 dagen",
	} {
		if got := dailyDuration(d); got != want {
			t.Errorf("%v: %q", d, got)
		}
	}
}
