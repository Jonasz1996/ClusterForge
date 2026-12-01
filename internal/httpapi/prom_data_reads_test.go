package httpapi

import (
	"strings"
	"testing"
	"time"
)

// Backlog 217: lezingen van /api/v1/data per tabel in /metrics.
func TestDataReads(t *testing.T) {
	var d dataReads
	m := &promWriter{}
	d.write(m)
	if m.b.String() != "" {
		t.Fatalf("zonder lezingen: %q", m.b.String())
	}
	at := time.Unix(1764576000, 0)
	d.note("uptime_daily", at.Add(-time.Hour))
	d.note("uptime_daily", at)
	d.note("flows_hourly", at)
	d.truncated("flows_hourly")
	d.truncated("onbekend")
	m = &promWriter{}
	d.write(m)
	out := m.b.String()
	for _, want := range []string{
		`clusterforge_data_reads_total{table="flows_hourly"} 1`,
		`clusterforge_data_reads_total{table="uptime_daily"} 2`,
		`clusterforge_data_last_read_timestamp_seconds{table="uptime_daily"} 1.764576e+09`,
		`clusterforge_data_truncated_total{table="flows_hourly"} 1`,
		`clusterforge_data_truncated_total{table="uptime_daily"} 0`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("mist %q in:\n%s", want, out)
		}
	}
	if strings.Contains(out, "onbekend") {
		t.Errorf("afkappen zonder lezing telt mee:\n%s", out)
	}
}
