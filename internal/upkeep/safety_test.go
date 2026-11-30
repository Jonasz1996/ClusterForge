package upkeep

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/diskwatch"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/jobs"
	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
	"github.com/Jonasz1996/clusterforge/internal/updates"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// grownBus speelt een agent na waar libretranslate core dumps schrijft.
type grownBus struct {
	mu      sync.Mutex
	scripts []string
}

func (b *grownBus) Run(_ context.Context, _ uuid.UUID, req protocol.RunRequest) (protocol.RunResponse, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if req.Op == protocol.RunStart {
		b.scripts = append(b.scripts, req.Spec.Script)
		return protocol.RunResponse{Status: &protocol.RunStatus{State: protocol.RunRunning, StartedAt: time.Now()}}, nil
	}
	now := time.Now()
	exit := 0
	out := "CFUPKEEP\tused\tbefore\t90000000000\nCFUPKEEP\titem\tcontainer_cores\tok\t0 core dumps\nCFUPKEEP\tused\tafter\t89000000000\n" +
		"CFUPKEEP\tpct\t92\t/\n" +
		"CFUPKEEP\tdir\t95000000000\t/\nCFUPKEEP\tdir\t60000000000\t/var\nCFUPKEEP\tdir\t58000000000\t/var/lib\n" +
		"CFUPKEEP\tdir\t57000000000\t/var/lib/docker\nCFUPKEEP\tdir\t2000000000\t/var/log\n" +
		"CFUPKEEP\tctr\tlibretranslate\t44GB (virtual 46GB)\nCFUPKEEP\tctr\tagenda\t12MB (virtual 300MB)\nKlaar.\n"
	return protocol.RunResponse{Status: &protocol.RunStatus{State: protocol.RunOK, StartedAt: now, EndedAt: &now, Exit: &exit},
		Output: out, Offset: int64(len(out))}, nil
}

func TestSafetyNet(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	log := slog.New(slog.DiscardHandler)
	ev := events.NewWriter(store.New(pool), log)
	runner := jobs.NewRunner(pool, ev, log)
	runner.Poll = 50 * time.Millisecond
	bus := &grownBus{}
	s := NewService(pool, ev, runner, bus, log)
	s.Run.Poll = 10 * time.Millisecond
	s.Gate.Poll = 20 * time.Millisecond
	rctx, cancel := context.WithCancel(ctx)
	defer cancel()
	go func() {
		for rctx.Err() == nil {
			_, _ = pool.Exec(rctx, `UPDATE node_status SET heartbeat_at = clock_timestamp()`)
			time.Sleep(30 * time.Millisecond)
		}
	}()
	go runner.Run(rctx)

	node := seed(t, pool, "docker-trippel1", nil)
	s.Nodes = func(context.Context) ([]updates.Node, error) {
		return []updates.Node{{NodeID: node, Hostname: "docker-trippel1", Online: true}}, nil
	}
	ratio := 0.87
	s.Disk = func(context.Context) ([]diskwatch.Node, error) {
		return []diskwatch.Node{{NodeID: node, Hostname: "docker-trippel1", Online: true, Ratio: ratio, Mount: "/", Level: diskwatch.LevelWarn}}, nil
	}
	// Een vorige meting van gisteren: toen was libretranslate klein.
	prev, _ := json.Marshal(Result{Items: []ItemRes{}, DB: []DBRes{}, Tables: []TableRes{}, FullPct: 40, FullMount: "/",
		Dirs:       []Usage{{"/", 50e9}, {"/var", 15e9}, {"/var/lib", 13e9}, {"/var/lib/docker", 12e9}, {"/var/log", 2e9}},
		Containers: []Usage{{"libretranslate", 100e6}, {"agenda", 12e6}}})
	if _, err := pool.Exec(ctx, `INSERT INTO upkeep_results (job_id, node_id, hostname, mode, at, ok, result) VALUES ($1, $2, 'docker-trippel1', 'run', now() - interval '1 day', true, $3)`,
		uuid.New(), node, prev); err != nil {
		t.Fatal(err)
	}

	// 87 %: het onderhoud staat uit, toch ruimt het vangnet op; nog geen alarm.
	if sa, _ := s.Scope(ctx, ScopeStandalone); sa.Effective.Enabled {
		t.Fatal("onderhoud hoort standaard uit te staan")
	}
	now := time.Now()
	if err := s.Tick(ctx, now); err != nil {
		t.Fatal(err)
	}
	runs, _ := s.lastRuns(ctx)
	r, ok := runs[urgentScope(node)]
	if !ok || r.JobID == nil || !strings.Contains(r.Note, "vangnet") {
		t.Fatalf("geen spoedbeurt: %+v", runs)
	}
	waitJob(t, pool, *r.JobID)
	bus.mu.Lock()
	script := bus.scripts[0]
	bus.mu.Unlock()
	if !strings.Contains(script, "crashbestanden in containers") || strings.Contains(script, "daemon.json") || strings.Contains(script, "ANALYZE") {
		t.Fatal("het vangnet ruimt alleen op en stelt niets vast in")
	}
	if _, ok := runs[alarmScope(node)]; ok {
		t.Fatal("alarm onder 90 %")
	}
	// Binnen 6 uur geen tweede spoedbeurt.
	if err := s.Tick(ctx, now.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if bus.mu.Lock(); len(bus.scripts) != 1 {
		t.Fatalf("%d beurten", len(bus.scripts))
	}
	bus.mu.Unlock()

	// 92 %: alarm met de grootste groeier.
	ratio = 0.92
	if err := s.Tick(ctx, now.Add(2*time.Minute)); err != nil {
		t.Fatal(err)
	}
	var raw []byte
	if err := pool.QueryRow(ctx, `SELECT payload FROM events WHERE action = 'node.disk_alarm'`).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var p struct {
		Pct     int    `json:"pct"`
		Summary string `json:"summary"`
		Grower  Grower `json:"grower"`
	}
	_ = json.Unmarshal(raw, &p)
	if p.Pct != 92 || p.Grower.Kind != "container" || p.Grower.Name != "libretranslate" || !strings.Contains(p.Summary, "libretranslate") {
		t.Fatalf("alarm: %s", raw)
	}
	// Niet nog eens binnen de 6 uur.
	if err := s.Tick(ctx, now.Add(3*time.Minute)); err != nil {
		t.Fatal(err)
	}
	var n int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'node.disk_alarm'`).Scan(&n)
	if n != 1 {
		t.Fatalf("%d alarmen", n)
	}

	// Vangnet uit: niets meer.
	off := DefaultSafety
	off.Enabled = false
	if _, err := s.SetSafety(ctx, events.System(), nil, off); err != nil {
		t.Fatal(err)
	}
	if err := s.Tick(ctx, now.Add(7*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if bus.mu.Lock(); len(bus.scripts) != 1 {
		t.Fatalf("vangnet uit, toch %d beurten", len(bus.scripts))
	}
	bus.mu.Unlock()
	if _, err := s.SetSafety(ctx, events.System(), nil, Safety{Enabled: true, CleanupPct: 90, AlarmPct: 85, AlarmHours: 6}); err == nil {
		t.Fatal("alarm onder opruimen hoort geweigerd")
	}
}

func TestBiggest(t *testing.T) {
	cur := Measurement{At: time.Now(), Result: Result{FullMount: "/", Dirs: []Usage{{"/", 90}, {"/srv", 60}, {"/srv/app", 55}, {"/srv/app/logs", 54}, {"/var", 20}}}}
	prev := Measurement{At: time.Now().Add(-time.Hour), Result: Result{Dirs: []Usage{{"/", 40}, {"/srv", 10}, {"/srv/app", 6}, {"/srv/app/logs", 5}, {"/var", 20}}}}
	g, ok := Biggest(cur, &prev)
	if !ok || g.Name != "/srv/app/logs" || g.Delta != 49 || g.Kind != "map" {
		t.Fatalf("%+v", g)
	}
	// Zonder vorige meting: de grootste map, zonder groei.
	g, _ = Biggest(cur, nil)
	if g.Name != "/srv/app/logs" || g.Delta != 0 || g.Since != nil {
		t.Fatalf("zonder vorige: %+v", g)
	}
	txt := AlarmText("web1", 93, "/", &g, nil, time.UTC)
	if !strings.Contains(txt, "93 %") || !strings.Contains(txt, "/srv/app/logs") {
		t.Fatal(txt)
	}
}
