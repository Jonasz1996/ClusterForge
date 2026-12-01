package capacity

import (
	"context"
	"io"
	"log/slog"
	"math"
	"strconv"
	"testing"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
)

func TestTrend(t *testing.T) {
	day := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	var pts []Point
	for i := 0; i < 10; i++ {
		pts = append(pts, Point{Day: day.AddDate(0, 0, i), Used: int64(100 + 10*i), Size: 300})
	}
	per, left, ok := Trend(pts)
	if !ok || math.Abs(per-10) > 1e-9 || left == nil || math.Abs(*left-11) > 1e-9 {
		t.Fatalf("groei %v, vol over %v, ok %v", per, left, ok)
	}
	// Krimpt: geen datum.
	shrink := []Point{}
	for i := 0; i < 6; i++ {
		shrink = append(shrink, Point{Day: day.AddDate(0, 0, i), Used: int64(200 - i), Size: 300})
	}
	if _, left, ok := Trend(shrink); !ok || left != nil {
		t.Fatalf("krimpen: %v %v", left, ok)
	}
	// Te weinig metingen of te kort.
	if _, _, ok := Trend(pts[:4]); ok {
		t.Fatal("4 metingen geven een trend")
	}
	short := []Point{}
	for i := 0; i < 6; i++ {
		short = append(short, Point{Day: day.Add(time.Duration(i) * time.Hour), Used: int64(i), Size: 10})
	}
	if _, _, ok := Trend(short); ok {
		t.Fatal("één dag geeft een trend")
	}
	if DaysText(0.2) != "binnen een dag" || DaysText(1) != "over 1 dag" || DaysText(9) != "over 9 dagen" || DaysText(30) != "over 4 weken" {
		t.Fatal("tekst")
	}
}

func TestCollectAndList(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	s := NewService(pool, slog.New(slog.NewTextHandler(io.Discard, nil)))
	var nodeID string
	if err := pool.QueryRow(ctx, `INSERT INTO nodes (hostname) VALUES ('db-01') RETURNING id::text`).Scan(&nodeID); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.Local)
	// Tien dagen: / groeit 1 GiB per dag op 20 GiB, nu 15 GiB.
	for i := 9; i >= 0; i-- {
		used := int64(15-i) << 30
		facts := `{"filesystems":[{"mount":"/","type":"ext4","size_bytes":21474836480,"used_bytes":` + itoa(used) + `},{"mount":"/run","type":"tmpfs","size_bytes":1073741824,"used_bytes":1}]}`
		if _, err := pool.Exec(ctx, `INSERT INTO node_facts (node_id, facts, hash, collected_at) VALUES ($1, $2::jsonb, 'x', now())
			ON CONFLICT (node_id) DO UPDATE SET facts = EXCLUDED.facts`, nodeID, facts); err != nil {
			t.Fatal(err)
		}
		s.Now = func() time.Time { return now.AddDate(0, 0, -i) }
		if err := s.Collect(ctx); err != nil {
			t.Fatal(err)
		}
	}
	s.Now = func() time.Time { return now }
	items, weeks, err := s.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if weeks != 4 || len(items) != 1 {
		t.Fatalf("items %+v weken %d", items, weeks)
	}
	it := items[0]
	if it.Label != "db-01 /" || it.DaysLeft == nil || math.Abs(*it.DaysLeft-5) > 0.01 || !it.Soon || len(it.Points) != 10 {
		t.Fatalf("item %+v", it)
	}
	if err := s.SetWeeks(ctx, 0); err != ErrWeeks {
		t.Fatalf("0 weken: %v", err)
	}
}

func itoa(n int64) string { return strconv.FormatInt(n, 10) }
