package eventseal

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
)

func TestDigestFields(t *testing.T) {
	c := uuid.New()
	base := Row{ID: 1, TS: time.UnixMicro(1700000000123456), ActorType: "user", ActorID: "a", SubjectType: "node", SubjectID: "x", ClusterID: &c, Action: "node.created", Payload: `{"a": 1}`}
	d := Digest(base)
	for name, r := range map[string]Row{
		"id":      func() Row { r := base; r.ID = 2; return r }(),
		"ts":      func() Row { r := base; r.TS = r.TS.Add(time.Microsecond); return r }(),
		"payload": func() Row { r := base; r.Payload = `{"a": 2}`; return r }(),
		"cluster": func() Row { r := base; r.ClusterID = nil; return r }(),
		// Een teken van het ene veld naar het andere schuiven telt ook.
		"grens": func() Row { r := base; r.ActorID, r.SubjectType = "an", "ode"; return r }(),
	} {
		if string(Digest(r)) == string(d) {
			t.Errorf("%s: zelfde digest", name)
		}
	}
	if string(Digest(base)) != string(d) {
		t.Fatal("niet stabiel")
	}
}

// Backlog 75: zegelen, nakijken, en elke soort knoeien valt op.
func TestSealAndVerify(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	s := NewService(pool, slog.New(slog.NewTextHandler(io.Discard, nil)))
	insert := func(ts time.Time, action string) {
		t.Helper()
		if _, err := pool.Exec(ctx, `INSERT INTO events (ts, actor_type, subject_type, subject_id, action, payload)
			VALUES ($1, 'system', 'node', $2, $3, '{"x": 1, "y": "z"}')`, ts, uuid.NewString(), action); err != nil {
			t.Fatal(err)
		}
	}
	old := time.Now().Add(-time.Hour)
	for i := range 7 {
		insert(old.Add(time.Duration(i)*time.Second), "node.created")
	}
	insert(time.Now(), "node.created") // te vers: nog niet zegelen
	n, err := s.Seal(ctx)
	if err != nil || n < 7 {
		t.Fatalf("zegelen: %d %v", n, err)
	}
	if n2, err := s.Seal(ctx); err != nil || n2 != 0 {
		t.Fatalf("tweede keer: %d %v", n2, err)
	}
	res, err := s.Verify(ctx)
	if err != nil || len(res.Problems) != 0 || res.Sealed != int64(n) || len(res.Head) != 64 || res.Unsealed != 0 {
		t.Fatalf("nakijken: %+v %v", res, err)
	}
	if s.Last() == nil || s.Last().Head != res.Head {
		t.Fatal("Last")
	}
	// Een late regel met een lager tijdstip wordt later toch gezegeld.
	insert(old.Add(30*time.Minute), "node.late")
	if n, oldest, err := s.Lag(ctx); err != nil || n != 1 || oldest == nil {
		t.Fatalf("achterstand: %d %v %v", n, oldest, err)
	}
	if n, err := s.Seal(ctx); err != nil || n != 1 {
		t.Fatalf("laat: %d %v", n, err)
	}

	// Knoeien buiten de triggers om, zoals een beheerder van de database.
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	var first, second, third int64
	if err := pool.QueryRow(ctx, `SELECT (array_agg(event_id ORDER BY seq))[1], (array_agg(event_id ORDER BY seq))[2], (array_agg(event_id ORDER BY seq))[3] FROM event_seals`).Scan(&first, &second, &third); err != nil {
		t.Fatal(err)
	}
	exec(`ALTER TABLE events DISABLE TRIGGER events_no_update`)
	exec(`UPDATE events SET payload = '{"x": 2, "y": "z"}' WHERE id = $1`, first)
	exec(`DELETE FROM events WHERE id = $1`, second)
	exec(`ALTER TABLE events ENABLE TRIGGER events_no_update`)
	exec(`ALTER TABLE event_seals DISABLE TRIGGER event_seals_no_change`)
	exec(`UPDATE event_seals SET digest = '\x00' WHERE event_id = $1`, third)
	exec(`ALTER TABLE event_seals ENABLE TRIGGER event_seals_no_change`)
	res, err = s.Verify(ctx)
	if err != nil {
		t.Fatal(err)
	}
	kinds := map[int64][]string{}
	for _, p := range res.Problems {
		kinds[p.EventID] = append(kinds[p.EventID], p.Kind)
	}
	if len(kinds[first]) != 1 || kinds[first][0] != "changed" ||
		len(kinds[second]) != 1 || kinds[second][0] != "deleted" ||
		len(kinds[third]) != 2 || kinds[third][0] != "chain" || kinds[third][1] != "changed" {
		t.Fatalf("problemen: %+v", res.Problems)
	}

	// De triggers houden het gewone pad tegen.
	if _, err := pool.Exec(ctx, `DELETE FROM event_seals`); err == nil {
		t.Fatal("zegels verwijderen lukte")
	}
}
