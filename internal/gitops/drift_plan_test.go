package gitops

import (
	"encoding/json"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/drift"
	"github.com/Jonasz1996/clusterforge/internal/templates"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// TestWithDrift: een bestand uit de template dat op de node anders staat,
// komt mee in het plan van Toepassen, ook als de specificatie het niet
// verandert (een nieuwere template met een ander script). Genegeerde
// afwijkingen, pakketten en commando's blijven voor Drift herstellen.
func TestWithDrift(t *testing.T) {
	file := func(p string) templates.Step {
		return templates.Step{Step: protocol.Step{File: &protocol.FileStep{Path: p, Content: "x"}}, Title: "bestand " + p}
	}
	pkg := templates.Step{Step: protocol.Step{Package: &protocol.PackageStep{Names: []string{"curl"}}}}
	after := []templates.Step{pkg, file("/usr/local/lib/clusterforge/platform-ctl.sh"), file("/etc/keepalived/keepalived.conf"), file("/etc/x.conf")}
	raw, _ := json.Marshal([]drift.Finding{
		{Key: "file:/usr/local/lib/clusterforge/platform-ctl.sh:content", Step: "file:/usr/local/lib/clusterforge/platform-ctl.sh"},
		{Key: "file:/etc/keepalived/keepalived.conf:content", Step: "file:/etc/keepalived/keepalived.conf"},
		{Key: "file:/etc/x.conf:content", Step: "file:/etc/x.conf", Ignored: true},
		{Key: "package:curl:installed", Step: "package:curl"},
	})
	drifted := driftSteps(raw)
	// keepalived.conf staat al in het plan door een andere parameter.
	planned := []StepChange{{Step: "file:/etc/keepalived/keepalived.conf", IDs: []string{"file:/etc/keepalived/keepalived.conf"}, Change: "changed"}}
	got := withDrift(planned, after, drifted)
	if len(got) != 2 || got[1].Step != "file:/usr/local/lib/clusterforge/platform-ctl.sh" || got[1].Summary != driftSummary || got[1].Change != "changed" {
		t.Fatalf("plan: %+v", got)
	}
	// Bij het toepassen uit Git komt dezelfde stap terug uit het plan.
	p := Plan{Nodes: []PlanNode{{Hostname: "media-01", Steps: got}}}
	if again := withDrift(planned, after, planDrift(p, "media-01")); len(again) != 2 || again[1].Step != got[1].Step {
		t.Fatalf("opnieuw: %+v", again)
	}
	if none := withDrift(nil, after, driftSteps(nil)); len(none) != 0 {
		t.Fatalf("zonder drift: %+v", none)
	}
}
