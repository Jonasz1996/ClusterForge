package httpapi

import (
	"slices"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/plugins"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

// Regel Jonas 6/12: elke functie buiten de kern is een plugin die je aan- en
// uitzet; uit = zijn API geeft 404 plugin_off, de gegevens blijven.
func TestPlugins(t *testing.T) {
	e, c := adminClient(t)
	type plugin struct {
		Key     string   `json:"key"`
		Enabled bool     `json:"enabled"`
		Web     []string `json:"web"`
	}
	var list struct {
		Plugins []plugin `json:"plugins"`
	}
	if s := c.do("GET", "/api/v1/plugins", nil, &list); s != 200 || len(list.Plugins) < 5 {
		t.Fatalf("lijst: %d %+v", s, list)
	}
	for _, p := range list.Plugins {
		if cat, _ := plugins.Find(p.Key); p.Enabled != cat.Default {
			t.Fatalf("%s: aan=%v, standaard %v", p.Key, p.Enabled, cat.Default)
		}
	}
	if s := c.do("GET", "/api/v1/crowdsec", nil, nil); s != 200 {
		t.Fatalf("crowdsec aan: %d", s)
	}
	var got plugin
	if s := c.do("PUT", "/api/v1/plugins/crowdsec", map[string]any{"enabled": false}, &got); s != 200 || got.Enabled {
		t.Fatalf("uitzetten: %d %+v", s, got)
	}
	var errBody struct {
		Error string `json:"error"`
	}
	if s := c.do("GET", "/api/v1/crowdsec", nil, &errBody); s != 404 || errBody.Error != "plugin_off" {
		t.Fatalf("crowdsec uit: %d %+v", s, errBody)
	}
	// De kern blijft werken.
	if s := c.do("GET", "/api/v1/clusters", nil, nil); s != 200 {
		t.Fatalf("kern: %d", s)
	}
	var n int
	if err := e.pool.QueryRow(t.Context(), `SELECT count(*) FROM events WHERE action = 'plugin.disabled' AND subject_id = 'crowdsec'`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("logboek: %d %v", n, err)
	}
	if s := c.do("PUT", "/api/v1/plugins/bestaat-niet", map[string]any{"enabled": false}, nil); s != 404 {
		t.Fatalf("onbekend: %d", s)
	}
	e.createUser("kijker", "een-lang-wachtwoord", store.UserRoleViewer)
	v := e.client()
	if s, _, _ := v.login("kijker", "een-lang-wachtwoord", ""); s != 200 {
		t.Fatal("login kijker")
	}
	if s := v.do("PUT", "/api/v1/plugins/crowdsec", map[string]any{"enabled": true}, nil); s != 403 {
		t.Fatalf("viewer: %d", s)
	}
	if s := c.do("PUT", "/api/v1/plugins/crowdsec", map[string]any{"enabled": true}, nil); s != 200 {
		t.Fatalf("aanzetten: %d", s)
	}
	if s := c.do("GET", "/api/v1/crowdsec", nil, nil); s != 200 {
		t.Fatalf("crowdsec weer aan: %d", s)
	}
}

func TestAttentionWithoutOffPlugins(t *testing.T) {
	e, c := adminClient(t)
	items := []gen.AttentionItem{{Id: "a", Href: "/zabbix/problemen"}, {Id: "b", Href: "/clusters"}, {Id: "c", Href: "/crowdsec?x=1"}}
	if got := e.api.withoutOffPlugins(slices.Clone(items)); len(got) != 3 {
		t.Fatalf("alles aan: %d", len(got))
	}
	if s := c.do("PUT", "/api/v1/plugins/zabbix", map[string]any{"enabled": false}, nil); s != 200 {
		t.Fatalf("uitzetten: %d", s)
	}
	got := e.api.withoutOffPlugins(slices.Clone(items))
	if len(got) != 2 || got[0].Id != "b" || got[1].Id != "c" {
		t.Fatalf("zabbix uit: %+v", got)
	}
}
