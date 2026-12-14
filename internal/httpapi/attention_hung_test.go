package httpapi

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

func TestHungItems(t *testing.T) {
	id := uuid.New()
	rows := []store.ListHungCommandFactsRow{
		{ID: id, Hostname: "ultra7plus", HungCommands: []byte(`[
			{"command":"pvesh get /nodes/ultra7plus/storage --output-format json","since":"2026-11-23T10:00:00Z","processes":2,"programs":["pvesh","iscsiadm"]},
			{"command":"achtergebleven processen van een vorige agent","processes":147,"programs":["iscsiadm"]}]`)},
		{ID: uuid.New(), Hostname: "kapot", HungCommands: []byte(`{}`)},
	}
	items := hungItems(rows)
	if len(items) != 1 {
		t.Fatalf("items=%+v", items)
	}
	it := items[0]
	if it.Id != "agent-hung-"+id.String() || it.Href != "/nodes/detail?id="+id.String() || it.Help == nil {
		t.Fatalf("%+v", it)
	}
	if it.Title != "Statuscommando hangt op ultra7plus (pvesh, iscsiadm, 149 processen)" {
		t.Fatalf("titel %q", it.Title)
	}
	if !strings.Contains(it.Detail, "pvesh get /nodes/ultra7plus/storage") || !strings.Contains(it.Detail, "147 processen") || !strings.Contains(it.Detail, "(sinds ") {
		t.Fatalf("detail %q", it.Detail)
	}
}

func TestAttentionHungCommands(t *testing.T) {
	e := newTestEnv(t)
	e.createUser("jonas", "een-lang-wachtwoord", store.UserRoleViewer)
	c := e.client()
	c.login("jonas", "een-lang-wachtwoord", "")
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `INSERT INTO nodes (hostname) VALUES ('ultra7plus'), ('oud'), ('gezond')`); err != nil {
		t.Fatal(err)
	}
	hung := `{"hostname":"x","hung_commands":[{"command":"pvesh get /nodes/ultra7plus/storage","processes":1,"programs":["iscsiadm"]}]}`
	if _, err := e.pool.Exec(ctx, `INSERT INTO node_facts (node_id, hash, facts, collected_at)
		SELECT id, 'h', CASE hostname WHEN 'gezond' THEN '{"hostname":"x"}'::jsonb ELSE $1::jsonb END,
		       CASE hostname WHEN 'oud' THEN now() - interval '3 hours' ELSE now() END
		FROM nodes`, hung); err != nil {
		t.Fatal(err)
	}
	var a struct {
		Items []struct {
			ID    string `json:"id"`
			Title string `json:"title"`
		} `json:"items"`
	}
	if s := c.do("GET", "/api/v1/attention", nil, &a); s != 200 {
		t.Fatalf("attention: %d", s)
	}
	var titles []string
	for _, it := range a.Items {
		if strings.HasPrefix(it.ID, "agent-hung-") {
			titles = append(titles, it.Title)
		}
	}
	// Alleen ultra7plus: 'oud' heeft facts van drie uur geleden.
	if len(titles) != 1 || titles[0] != "Statuscommando hangt op ultra7plus (iscsiadm, 1 proces)" {
		t.Fatalf("hangende commando's: %v (%+v)", titles, a.Items)
	}
}
