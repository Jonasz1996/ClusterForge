package selfhost

import (
	"slices"
	"testing"

	"github.com/google/uuid"
)

func TestParseReadiness(t *testing.T) {
	r, ok := parseReadiness([]string{"klaar=0", "reden=Docker draait niet; maar 25 MB geheugen vrij", "mem_mb=25", "hersteld=", "vip=0"})
	if !ok || r.Ready || r.MemMB != 25 || r.Reason != "Docker draait niet; maar 25 MB geheugen vrij" {
		t.Fatalf("%+v", r)
	}
	if _, ok := parseReadiness([]string{"index=2"}); ok {
		t.Fatal("zonder klaar= geen oordeel")
	}
}

// Incident 6/12: één alarm per toestand, en een melding als het weer goed is.
func TestNoteReadinessOnce(t *testing.T) {
	s := &Service{}
	var got []string
	s.standbyHook = func(action string) { got = append(got, action) }
	c, n := uuid.New(), uuid.New()
	bad := Readiness{Reason: "maar 25 MB geheugen vrij"}
	s.noteReadiness(t.Context(), c, n, "cf-02", Readiness{Ready: true})
	s.noteReadiness(t.Context(), c, n, "cf-02", bad)
	s.noteReadiness(t.Context(), c, n, "cf-02", bad)
	s.noteReadiness(t.Context(), c, n, "cf-02", Readiness{Ready: true, Fixed: "cf-clusterforge stond op failed; gewist"})
	want := []string{"clusterforge.standby_not_ready", "clusterforge.standby_fixed", "clusterforge.standby_ready"}
	if !slices.Equal(got, want) {
		t.Fatalf("%v", got)
	}
}
