package zabbixmon

import (
	"context"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/zabbixagent"
)

// TestProblemDetail: een opgelost probleem met zijn bevestigingen, de
// oudste eerst, en de koppeling met de node uit de laatste ronde.
func TestProblemDetail(t *testing.T) {
	f := &paramFake{fn: func(m string, p map[string]any) string {
		if m != "event.get" {
			return `[]`
		}
		ids := p["eventids"].([]any)
		switch ids[0] {
		case "500":
			return `[{"eventid":"500","objectid":"77","clock":"1764500000","name":"db1: Disk full","severity":"4","acknowledged":"1","suppressed":"0",
				"opdata":"95 %","r_eventid":"501","tags":[{"tag":"scope","value":"capacity"}],"hosts":[{"hostid":"10","name":"db1"}],
				"acknowledges":[
					{"clock":"1764500600","message":"gesloten na opruimen","action":"5","username":"jonas","name":"Jonas","surname":"B"},
					{"clock":"1764500300","message":"ik kijk","action":"10","old_severity":"4","new_severity":"3","username":"collega"}
				]}]`
		case "501":
			return `[{"clock":"1764500700"}]`
		}
		return `[]`
	}}
	srv := httptest.NewServer(f)
	defer srv.Close()
	s := NewService(nil, nil, nil, nil)
	s.Client = func(context.Context) (API, string, error) {
		return &zabbixagent.Client{URL: srv.URL, Token: "t"}, srv.URL, nil
	}
	node := &NodeLink{NodeID: uuid.New(), Hostname: "db1"}
	s.snap = &Snapshot{Hosts: []Host{{HostID: "10", Name: "db1", Node: node}}}

	d, err := s.ProblemDetail(context.Background(), "500")
	if err != nil {
		t.Fatal(err)
	}
	if d.Open || d.Resolved == nil || d.Resolved.Unix() != 1764500700 || d.Problem.Name != "db1: Disk full" || d.Problem.Hosts[0].Node != node {
		t.Fatalf("detail: %+v", d)
	}
	if len(d.History) != 2 || d.History[0].User != "collega" || d.History[1].User != "Jonas B (jonas)" {
		t.Fatalf("geschiedenis: %+v", d.History)
	}
	if got := strings.Join(d.History[0].Actions, ", "); got != "bevestigd, ernst van hoog naar gemiddeld" {
		t.Fatalf("acties: %s", got)
	}
	if got := strings.Join(d.History[1].Actions, ", "); got != "gesloten" || d.History[1].Message != "gesloten na opruimen" {
		t.Fatalf("sluiten: %s %q", got, d.History[1].Message)
	}
	if _, err := s.ProblemDetail(context.Background(), "9"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("onbekend: %v", err)
	}
}
