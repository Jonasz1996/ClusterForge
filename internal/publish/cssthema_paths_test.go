package publish

import (
	"errors"
	"maps"
	"slices"
	"strings"
	"testing"
	"time"
)

// De randgevallen van de paden die je bij de cssthema-koppeling invult.
func TestCleanStartPaths(t *testing.T) {
	got, err := cleanStartPaths(map[string]string{
		" Plex.JBogaert.be ": "web",       // hoofdletters, spaties, zonder /
		"npm.jbogaert.be":    "/",         // "/" = geen eigen startpad
		"":                   "/leeg",     // geen domein: weg
		"grafana.x":          "  ",        // geen pad: weg
		"ha.jbogaert.be":     "/lovelace", // gewoon
	})
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{"plex.jbogaert.be": "/web", "ha.jbogaert.be": "/lovelace"}
	if !maps.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}

	for name, in := range map[string]map[string]string{
		"wildcard":   {"*.jbogaert.be": "/web"},
		"met poort":  {"plex.jbogaert.be:32400": "/web"},
		"query":      {"plex.jbogaert.be": "/web?x=1"},
		"fragment":   {"plex.jbogaert.be": "/#/home"},
		"omhoog":     {"plex.jbogaert.be": "/web/../admin"},
		"spatie pad": {"plex.jbogaert.be": "/mijn pagina"},
	} {
		if _, err := cleanStartPaths(in); !isValidation(err) {
			t.Errorf("%s: want ValidationError, got %v", name, err)
		}
	}

	many := map[string]string{}
	for i := range 201 {
		many[string(rune('a'+i%26))+string(rune('a'+i/26))+".x"] = "/web"
	}
	if _, err := cleanStartPaths(many); !isValidation(err) {
		t.Errorf("201 startpaden: want ValidationError, got %v", err)
	}
}

func TestCleanHostPaths(t *testing.T) {
	got, err := cleanHostPaths(map[string][]string{
		"Grafana.JBogaert.be": {"login", "/login", " /admin/settings "}, // dubbel na normaliseren
		"npm.jbogaert.be":     {"", "  "},                               // geen paden: weg
		" ":                   {"/x"},                                   // geen domein: weg
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || !slices.Equal(got["grafana.jbogaert.be"], []string{"/login", "/admin/settings"}) {
		t.Fatalf("got %v", got)
	}

	for name, in := range map[string]map[string][]string{
		"wildcard":       {"*.jbogaert.be": {"/login"}},
		"alleen slash":   {"grafana.jbogaert.be": {"/"}},
		"query":          {"grafana.jbogaert.be": {"/login?next=/"}},
		"omhoog":         {"grafana.jbogaert.be": {"/../etc"}},
		"te veel paden":  {"grafana.jbogaert.be": {"/a", "/b", "/c", "/d", "/e", "/f"}},
		"te lang pad":    {"grafana.jbogaert.be": {"/" + strings.Repeat("a", 120)}},
		"domein met pad": {"grafana.jbogaert.be/login": {"/x"}},
	} {
		if _, err := cleanHostPaths(in); !isValidation(err) {
			t.Errorf("%s: want ValidationError, got %v", name, err)
		}
	}
}

func isValidation(err error) bool {
	var v ValidationError
	return errors.As(err, &v)
}

func TestCssRetryWait(t *testing.T) {
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	since := func(d time.Duration) *time.Time { at := now.Add(-d); return &at }
	for _, c := range []struct {
		failing *time.Time
		want    time.Duration
	}{
		{nil, cssthemaRetry},
		{since(5 * time.Minute), cssthemaRetry},
		{since(2 * time.Hour), 2 * time.Hour},
		{since(3 * 24 * time.Hour), cssthemaEvery},
	} {
		if got := cssRetryWait(CssthemaPage{FailingSince: c.failing}, now); got != c.want {
			t.Errorf("%v: got %v, want %v", c.failing, got, c.want)
		}
	}
	// Twee uur fout en een uur geleden geprobeerd: nog niet aan de beurt, na twee uur wel.
	tg := cssTarget{Version: "1"}
	p := CssthemaPage{Status: CSSError, Version: "1", FailingSince: since(2 * time.Hour), CheckedAt: since(time.Hour)}
	if cssDue(tg, p, true, now) {
		t.Fatal("te vroeg")
	}
	p.CheckedAt = since(2 * time.Hour)
	if !cssDue(tg, p, true, now) {
		t.Fatal("aan de beurt")
	}
}

func TestPlainPublic(t *testing.T) {
	for raw, want := range map[string]bool{
		"http://192.168.114.154":       false,
		"http://10.0.0.5:8080":         false,
		"http://127.0.0.1":             false,
		"http://[fe80::1]":             false,
		"http://cssthema":              false,
		"http://cssthema.lan":          false,
		"http://cssthema.home.arpa":    false,
		"https://cssthema.jbogaert.be": false,
		"http://cssthema.jbogaert.be":  true,
		"http://81.82.83.84":           true,
		"http://[2a02:1810::1]":        true,
		"":                             false,
	} {
		if got := plainPublic(raw); got != want {
			t.Errorf("%q: got %v, want %v", raw, got, want)
		}
	}
}
