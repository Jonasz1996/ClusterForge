package httpapi

import (
	"net/http"
	"os"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"go.yaml.in/yaml/v3"
)

// Backlog 85: de andere richting van #279. Elke route onder /api/v1 staat
// in api/openapi.yaml, of op undocumentedRoutes. Die lijst mag alleen
// korter worden: een nieuwe route hoort in openapi.yaml, zodat een script
// of de typegenerator hem kent.
func TestRoutesAreDocumented(t *testing.T) {
	e := newTestEnv(t)
	mux, ok := e.api.Handler().(*chi.Mux)
	if !ok {
		t.Fatalf("Handler is geen *chi.Mux maar %T", e.api.Handler())
	}
	raw, err := os.ReadFile("../../api/openapi.yaml")
	if err != nil {
		t.Fatal(err)
	}
	var spec struct {
		Paths map[string]map[string]any `yaml:"paths"`
	}
	if err := yaml.Unmarshal(raw, &spec); err != nil {
		t.Fatal(err)
	}
	param := regexp.MustCompile(`\{[^}]+\}`)
	documented := map[string]bool{}
	for p, ops := range spec.Paths {
		for m := range ops {
			documented[strings.ToUpper(m)+" "+param.ReplaceAllString(p, "{}")] = true
		}
	}
	allowed := map[string]bool{}
	for _, r := range undocumentedRoutes {
		allowed[r] = true
	}
	var missing, stale []string
	seen := map[string]bool{}
	_ = chi.Walk(mux, func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
		p, ok := strings.CutPrefix(route, "/api/v1")
		if !ok || p == "/*" {
			return nil
		}
		key := method + " " + param.ReplaceAllString(p, "{}")
		seen[key] = true
		if !documented[key] && !allowed[key] {
			missing = append(missing, key)
		}
		return nil
	})
	for _, r := range undocumentedRoutes {
		if documented[r] || !seen[r] {
			stale = append(stale, r)
		}
	}
	sort.Strings(missing)
	sort.Strings(stale)
	if len(missing) > 0 {
		t.Errorf("routes zonder beschrijving in openapi.yaml (zet ze erin):\n%s", strings.Join(missing, "\n"))
	}
	if len(stale) > 0 {
		t.Errorf("haal weg uit undocumentedRoutes (beschreven of verdwenen):\n%s", strings.Join(stale, "\n"))
	}
	if len(seen) < 100 {
		t.Fatalf("maar %d routes gevonden; loopt chi.Walk nog goed?", len(seen))
	}
}

// undocumentedRoutes: routes die (nog) niet in openapi.yaml staan. Een
// websocket of stream hoort hier; de rest mag naar openapi.yaml verhuizen.
var undocumentedRoutes = []string{
	"DELETE /attention/snoozes/{}",
	"GET /aiverslag",
	"GET /aiverslag/summary",
	"GET /aiverslag/{}/api",
	"GET /aiverslag/{}/overview",
	"GET /attention/snoozes",
	"GET /audit/integrity",
	"GET /auth/login-blocks",
	"GET /auto-brakes",
	"GET /auto-changes",
	"GET /backup-plan",
	"GET /capacity",
	"GET /clusters/{}/mailrelay",
	"GET /deploy/failed/{}",
	"GET /deploy/network",
	"GET /disk-wear",
	"GET /game-mode",
	"GET /game-modes",
	"GET /home-apps",
	"GET /metrics",
	"GET /nodes/{}/pentest",
	"GET /openapi.yaml",
	"GET /pbs-orphans",
	"GET /pentest/nodes",
	"GET /pve/console/{}",
	"GET /replacements",
	"GET /resources",
	"GET /resources/settings",
	"GET /runbook-steps",
	"GET /self",
	"GET /self/metrics-import",
	"GET /self/routes",
	"GET /settings/syslog",
	"GET /truenas",
	"GET /truenas/{}/api",
	"GET /truenas/{}/overview",
	"GET /update-snapshots",
	"GET /upkeep",
	"GET /upkeep/history",
	"GET /vip-advice",
	"GET /week",
	"GET /week-report",
	"GET /zabbix-problem",
	"POST /aiverslag/{}/call",
	"POST /aiverslag/{}/install",
	"POST /api-tokens/{}/rotate",
	"POST /attention/snoozes",
	"POST /audit/integrity",
	"POST /auth/login-blocks/unblock",
	"POST /auto-brakes/resume",
	"POST /clusters/{}/mailrelay/testmail",
	"POST /clusters/{}/params/reveal",
	"POST /deploy/failed/{}/cleanup",
	"POST /game-mode/end",
	"POST /game-mode/start",
	"POST /home-apps/doubt",
	"POST /home-apps/override",
	"POST /notify/send-now",
	"POST /pbs-orphans/delete",
	"POST /replacements",
	"POST /replacements/{}/cleanup",
	"POST /replacements/{}/hosts",
	"POST /resources/apply",
	"POST /security/import-tokens/{}/rotate",
	"POST /self/check-image",
	"POST /self/move",
	"POST /self/update",
	"POST /settings/syslog/test",
	"POST /truenas/{}/call",
	"POST /update-snapshots/delete",
	"POST /upkeep/scopes/{}/start",
	"POST /zabbix-problem/escalate",
	"PUT /capacity/settings",
	"PUT /nodes/{}/pentest",
	"PUT /replacements/{}",
	"PUT /resources/settings",
	"PUT /settings/syslog",
	"PUT /upkeep/scopes/{}",
}
