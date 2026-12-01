package databases

import (
	"context"
	"io"
	"log/slog"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// stuckBus antwoordt op DBStatus met een Galera-node en op DBStuck met de
// toestand per node, en onthoudt de acties.
type stuckBus struct {
	mu      sync.Mutex
	state   map[uuid.UUID]*protocol.DBStuckResult
	actions []string
	host    map[uuid.UUID]string
}

func (b *stuckBus) DB(_ context.Context, id uuid.UUID, req protocol.DBRequest) (protocol.DBResponse, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if req.Op == protocol.DBStatus {
		return protocol.DBResponse{Servers: []protocol.DBServer{galeraNode("", "Synced", 4)}}, nil
	}
	st := b.state[id]
	if req.Stuck.Action != protocol.StuckInspect {
		b.actions = append(b.actions, b.host[id]+":"+req.Stuck.Action)
	}
	if req.Stuck.Action == protocol.StuckKill {
		st.Threads = slices.DeleteFunc(st.Threads, func(t protocol.DBThread) bool { return t.ID == req.Stuck.ThreadID })
	}
	if req.Stuck.Action == protocol.StuckNoAutoUpgrade {
		st.AutoUpgrade = false
	}
	c := *st
	return protocol.DBResponse{Stuck: &c}, nil
}

func (b *stuckBus) did() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return slices.Clone(b.actions)
}

func TestCheckStuck(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	var cid uuid.UUID
	if err := pool.QueryRow(ctx, `INSERT INTO clusters (slug, name, type, environment) VALUES ('zabbix', 'Zabbix', 'generic', 'prod') RETURNING id`).Scan(&cid); err != nil {
		t.Fatal(err)
	}
	bus := &stuckBus{state: map[uuid.UUID]*protocol.DBStuckResult{}, host: map[uuid.UUID]string{}}
	ids := map[string]uuid.UUID{}
	for i, h := range []string{"zabbix-server-01", "zabbix-server-02", "zabbix-server-03", "oud"} {
		v := protocol.StuckSince
		if h == "oud" {
			v = protocol.StuckSince - 1
		}
		ids[h] = seedNode(t, pool, h, &cid, v, time.Second, "", "mariadb")
		o := synced(ids[h], h, 3)
		if i == 0 {
			o = zabbixStuck(71)
			o.Res.AutoUpgrade = true
		}
		bus.state[ids[h]], bus.host[ids[h]] = o.Res, h
	}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	s := NewService(pool, bus, log)
	s.Events = events.NewWriter(store.New(pool), log)
	now := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	s.Now = func() time.Time { return now }
	if err := s.SyncAll(ctx); err != nil {
		t.Fatal(err)
	}
	if err := s.CheckStuck(ctx); err != nil {
		t.Fatal(err)
	}
	// De query afgebroken en de automatische upgrade uitgezet; de oude
	// agent kreeg niets.
	if got := bus.did(); !slices.Equal(got, []string{"zabbix-server-01:kill", "zabbix-server-01:no_auto_upgrade"}) {
		t.Fatalf("acties: %q", got)
	}
	count := func(action string) int {
		var n int
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = $1 AND subject_id = $2`, action, ids["zabbix-server-01"].String()).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if count("cluster.database_stuck") != 1 || count("cluster.database_stuck_killed") != 1 || count("cluster.database_auto_upgrade_off") != 1 {
		t.Fatal("events ontbreken")
	}
	// Alleen melden: geen herstart, wel alarm.
	if err := s.SetSelfHealMode(ctx, events.System(), cid, SelfHealNotify); err != nil {
		t.Fatal(err)
	}
	if m, _ := SelfHealMode(ctx, pool, cid); m != SelfHealNotify {
		t.Fatalf("stand: %s", m)
	}
	// Nog altijd vast: een nieuwe query wacht op de metadata lock.
	bus.mu.Lock()
	st := bus.state[ids["zabbix-server-01"]]
	st.Threads = append(st.Threads, protocol.DBThread{ID: 15, User: "root", Command: "Query", Time: 1000, State: "Waiting for table metadata lock", Info: "alter table x"})
	bus.mu.Unlock()
	now = now.Add(2 * time.Minute)
	if err := s.CheckStuck(ctx); err != nil {
		t.Fatal(err)
	}
	if got := bus.did(); len(got) != 2 || count("cluster.database_stuck_alarm") != 1 {
		t.Fatalf("melden: %q %d", got, count("cluster.database_stuck_alarm"))
	}
	// Weer gezond met de stand auto: opgelost, en daarna mariadb-upgrade op
	// één node tegelijk.
	if err := s.SetSelfHealMode(ctx, events.System(), cid, SelfHealAuto); err != nil {
		t.Fatal(err)
	}
	bus.mu.Lock()
	bus.state[ids["zabbix-server-01"]] = synced(ids["zabbix-server-01"], "zabbix-server-01", 3).Res
	bus.mu.Unlock()
	now = now.Add(time.Minute)
	if err := s.CheckStuck(ctx); err != nil {
		t.Fatal(err)
	}
	if count("cluster.database_stuck_resolved") != 1 {
		t.Fatal("niet opgelost")
	}
	deadline := time.Now().Add(5 * time.Second)
	for len(bus.did()) < 3 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if got := bus.did(); len(got) != 3 || got[2] != "zabbix-server-01:upgrade" {
		t.Fatalf("upgrade: %q", got)
	}
	for s.upgradingAny() {
		time.Sleep(10 * time.Millisecond)
	}
	// Uit: geen vraag meer aan de agents.
	if err := s.SetSelfHealMode(ctx, events.System(), cid, SelfHealOff); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Minute)
	if err := s.CheckStuck(ctx); err != nil {
		t.Fatal(err)
	}
	if got := bus.did(); len(got) != 3 {
		t.Fatalf("uit: %q", got)
	}
	var changes int
	_ = pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'cluster.db_selfheal_changed'`).Scan(&changes)
	if changes != 3 {
		t.Fatalf("stand gewijzigd: %d", changes)
	}
	if err := s.SetSelfHealMode(ctx, events.System(), cid, "soms"); err == nil {
		t.Fatal("onbekende stand aanvaard")
	}
}

func (s *Service) upgradingAny() bool {
	s.stuck.mu.Lock()
	defer s.stuck.mu.Unlock()
	return len(s.stuck.upgrading) > 0
}

// Backlog 363: de CLI toont de clusters met MariaDB en zet de stand, met
// via=cli in het logboek.
func TestSelfHealCLI(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	var cid uuid.UUID
	if err := pool.QueryRow(ctx, `INSERT INTO clusters (slug, name, type, environment) VALUES ('zabbix', 'Zabbix', 'generic', 'prod') RETURNING id`).Scan(&cid); err != nil {
		t.Fatal(err)
	}
	seedNode(t, pool, "zdb1", &cid, protocol.StuckSince, time.Second, "", "mariadb")
	seedNode(t, pool, "zdb2", &cid, protocol.StuckSince, time.Second, "", "mariadb")
	if _, err := pool.Exec(ctx, `INSERT INTO db_servers (node_id, engine, running, synced_at) SELECT id, 'mariadb', true, now() FROM nodes`); err != nil {
		t.Fatal(err)
	}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	s := NewService(pool, nil, log)
	s.Events = events.NewWriter(store.New(pool), log)
	rows, err := s.SelfHealList(ctx)
	if err != nil || len(rows) != 1 || rows[0].Slug != "zabbix" || rows[0].Nodes != 2 || rows[0].Mode != SelfHealAuto {
		t.Fatalf("%+v %v", rows, err)
	}
	if _, err := s.ClusterBySlug(ctx, "bestaat-niet"); err == nil {
		t.Fatal("onbekend cluster aanvaard")
	}
	id, err := s.ClusterBySlug(ctx, "ZABBIX")
	if err != nil || id != cid {
		t.Fatalf("op naam: %v %v", id, err)
	}
	if err := s.SetSelfHealMode(ctx, events.System(), id, "soms"); err == nil {
		t.Fatal("onbekende stand aanvaard")
	}
	if err := s.SetSelfHealMode(ctx, events.System(), id, SelfHealNotify); err != nil {
		t.Fatal(err)
	}
	var via string
	if err := pool.QueryRow(ctx, `SELECT payload->>'via' FROM events WHERE action = 'cluster.db_selfheal_changed'`).Scan(&via); err != nil || via != "cli" {
		t.Fatalf("logboek: %q %v", via, err)
	}
	if rows, _ := s.SelfHealList(ctx); rows[0].Mode != SelfHealNotify {
		t.Fatalf("%+v", rows)
	}
}
