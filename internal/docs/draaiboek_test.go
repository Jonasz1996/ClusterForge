package docs

import (
	"strings"
	"testing"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/templates"
)

// TestDraaiboek: het draaiboek haalt alles uit wat ClusterForge weet en uit
// het draaiboek van de template, en laat tekst van de template nooit als
// Markdown door.
func TestDraaiboek(t *testing.T) {
	f := fleet()
	c := &f.Clusters[0]
	c.Template.Runbook = &templates.Runbook{
		About:    "Twee webservers achter een VIP.",
		Restart:  "Herstart nginx alleen na nginx -t.",
		Failover: "Na een overname niets te doen.",
		Backup:   "De site staat in Git [hier](https://evil.example).",
		Commands: []templates.RunbookCommand{{Title: "Config testen", Run: "nginx -t", On: "all"}},
		Alarms:   []templates.RunbookAlarm{{Alarm: "502 Bad Gateway", Do: "Kijk of de upstream draait.", Run: "curl -sI http://127.0.0.1/"}},
	}
	c.Cron.Managed = []CronManaged{{Name: "site", Describe: "elke minuut", Enabled: true, Sync: &CronSync{Source: "/var/www/", Target: "/var/www/"}}}
	md := Chapter(c, KindDraaiboek, Opts{Loc: time.UTC})
	for _, want := range []string{
		"# Web \\*front\\* \\<b\\>: draaiboek",
		"## Wat het is", "Twee webservers achter een VIP.", "| **web-01** | web | `10.0.20.11` | VM 201 op pve1, met HA (Thuislab) |",
		"**Heeft nodig:** postgres in DB.",
		"## Herstarten", "Herstart nginx alleen na nginx -t.", "`systemctl restart nginx.service`", "[Runbooks](runbooks.md#een-node-herstarten)",
		"## Failover", "`10.0.20.100` op `eth0`", "Na een overname niets te doen.", "**VIP overname**: geslaagd op 3 november 2026",
		"## Back-up", "hoogstens 30 uur", "`pbs:backup/vm/1`", "Sync **site**: `/var/www/` naar de andere nodes, elke minuut.",
		"De site staat in Git \\[hier\\](https://evil.example).",
		"## Handige commando's", "**Config testen** (op elke node)", "```sh\nnginx -t\n```",
		"## Alarmen", "### 502 Bad Gateway", "curl -sI http://127.0.0.1/", "### Split-brain", "### Afwijking (drift)", "### Back-up ontbreekt of is ouder dan 30 uur",
		"## Wat recent veranderde", "Nodes: `1` → `2`",
	} {
		if !strings.Contains(md, want) {
			t.Errorf("draaiboek mist %q:\n%s", want, md)
		}
	}
	// De alarmen van de template komen voor die van ClusterForge.
	if strings.Index(md, "### 502 Bad Gateway") > strings.Index(md, "### Cluster ligt plat") {
		t.Error("alarm van de template staat niet eerst")
	}

	// Zonder template, VIP, nodes en draaiboek: geen lege of foute stukken.
	bare := Cluster{Name: "Los", Slug: "los", Env: "lab"}
	md = Chapter(&bare, KindDraaiboek, Opts{Loc: time.UTC})
	for _, want := range []string{"geen: dit cluster komt niet uit een template", "Er staan nog geen nodes", "heeft geen VIP", "Er zijn nog geen revisies."} {
		if !strings.Contains(md, want) {
			t.Errorf("leeg draaiboek mist %q:\n%s", want, md)
		}
	}
	for _, not := range []string{"Split-brain", "Afwijking", "Handige commando's", "Back-up ontbreekt"} {
		if strings.Contains(md, not) {
			t.Errorf("leeg draaiboek noemt %q", not)
		}
	}
}

// TestDraaiboekNotes: een eigen notitie staat onder haar hoofdstuk, met wie
// en wanneer, en een notitie bij de commando's maakt dat hoofdstuk ook
// zonder commando's van de template.
func TestDraaiboekNotes(t *testing.T) {
	at := time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC)
	c := Cluster{Name: "Los", Slug: "los", Env: "lab", RunbookNotes: map[string]RunbookNote{
		"restart":  {Text: SummaryText("Eerst de **queue** leegmaken."), At: at, By: "jonas"},
		"commands": {Text: SummaryText("`redis-cli ping`"), At: at},
		"alarms":   {Text: SummaryText("Bel [Piet](https://evil.example) bij 502."), At: at},
	}}
	md := Chapter(&c, KindDraaiboek, Opts{Loc: time.UTC})
	for _, want := range []string{
		"**Eigen notitie** (jonas, 30 november 2026):\n\nEerst de **queue** leegmaken.",
		"## Handige commando's", "`redis-cli ping`",
		"### Eigen aanvullingen", "Bel Piet bij 502.",
	} {
		if !strings.Contains(md, want) {
			t.Errorf("draaiboek mist %q:\n%s", want, md)
		}
	}
	if strings.Contains(md, "evil.example") {
		t.Error("link uit een notitie staat in het draaiboek")
	}
	h, n := strings.Index(md, "## Herstarten"), strings.Index(md, "Eerst de **queue**")
	if !(h < n && n < strings.Index(md, "## Failover")) {
		t.Error("notitie bij Herstarten staat niet onder Herstarten")
	}
	if !IsRunbookSection("backup") || IsRunbookSection("revisies") {
		t.Error("IsRunbookSection klopt niet")
	}
}
