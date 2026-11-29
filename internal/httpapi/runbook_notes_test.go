package httpapi

import (
	"net/http"
	"strings"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

type testRunbookNotes struct {
	Sections []struct {
		Section   string  `json:"section"`
		Title     string  `json:"title"`
		Text      string  `json:"text"`
		UpdatedBy *string `json:"updated_by"`
	} `json:"sections"`
}

// TestRunbookNotes: een beheerder schrijft een eigen notitie, ze staat
// meteen in het draaiboek en in het logboek, en lege tekst haalt ze weg.
func TestRunbookNotes(t *testing.T) {
	e, c := adminClient(t)
	e.createUser("kijker", "een-lang-wachtwoord", store.UserRoleViewer)
	viewer := e.client()
	if s, _, _ := viewer.login("kijker", "een-lang-wachtwoord", ""); s != http.StatusOK {
		t.Fatalf("login: %d", s)
	}
	var cl cluster
	if s := c.do("POST", "/api/v1/clusters", map[string]any{"slug": "web", "name": "Web", "type": "keepalived", "environment": "lab"}, &cl); s != http.StatusCreated {
		t.Fatalf("cluster: %d", s)
	}
	q := "?cluster=" + cl.ID

	var notes testRunbookNotes
	if s := viewer.do("GET", "/api/v1/docs/notes"+q, nil, &notes); s != http.StatusOK || len(notes.Sections) != 6 ||
		notes.Sections[1].Section != "restart" || notes.Sections[1].Title != "Herstarten" || notes.Sections[1].Text != "" {
		t.Fatalf("leeg: %d %+v", s, notes)
	}
	in := map[string]any{"cluster": cl.ID, "section": "restart", "text": "Eerst de **queue** leegmaken.\r\nDaarna [hier](https://evil.example) kijken."}
	if s := viewer.do("PUT", "/api/v1/docs/notes", in, nil); s != http.StatusForbidden {
		t.Fatalf("kijker mag schrijven: %d", s)
	}
	for _, bad := range []map[string]any{
		{"cluster": cl.ID, "section": "revisies", "text": "x"},
		{"cluster": cl.ID, "section": "about", "text": strings.Repeat("x", 3001)},
	} {
		if s := c.do("PUT", "/api/v1/docs/notes", bad, nil); s != http.StatusBadRequest {
			t.Errorf("ongeldig %v: %d", bad["section"], s)
		}
	}
	if s := c.do("PUT", "/api/v1/docs/notes", map[string]any{"cluster": "00000000-0000-0000-0000-000000000001", "section": "about", "text": "x"}, nil); s != http.StatusNotFound {
		t.Errorf("onbekend cluster: %d", s)
	}
	if s := c.do("PUT", "/api/v1/docs/notes", in, &notes); s != http.StatusOK || !strings.HasPrefix(notes.Sections[1].Text, "Eerst de **queue**") ||
		notes.Sections[1].UpdatedBy == nil || *notes.Sections[1].UpdatedBy != "admin" {
		t.Fatalf("schrijven: %d %+v", s, notes)
	}
	var doc testDoc
	if s := viewer.do("GET", "/api/v1/docs/cluster/draaiboek"+q, nil, &doc); s != http.StatusOK ||
		!strings.Contains(doc.Content, "**Eigen notitie** (admin, ") || !strings.Contains(doc.Content, "Daarna hier kijken.") ||
		strings.Contains(doc.Content, "evil.example") || doc.Version == nil {
		t.Fatalf("draaiboek: %d %s", s, doc.Content)
	}

	// Dezelfde tekst nog eens: geen nieuw event.
	c.do("PUT", "/api/v1/docs/notes", in, nil)
	in["text"] = "  "
	if s := c.do("PUT", "/api/v1/docs/notes", in, &notes); s != http.StatusOK || notes.Sections[1].Text != "" {
		t.Fatalf("weghalen: %d %+v", s, notes)
	}
	var events struct {
		Items []struct {
			Action  string         `json:"action"`
			Payload map[string]any `json:"payload"`
		} `json:"items"`
	}
	c.do("GET", "/api/v1/events", nil, &events)
	var actions []string
	for _, ev := range events.Items[:2] {
		actions = append(actions, ev.Action)
	}
	if got := strings.Join(actions, ","); got != "docs.note_removed,docs.note_updated" || events.Items[0].Payload["title"] != "Herstarten" {
		t.Fatalf("events: %s %+v", got, events.Items)
	}
}
