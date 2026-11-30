package notify

import "testing"

// Backlog 76: per kanaal kiezen of het dagoverzicht, de weekmelding en de
// herinneringen erheen gaan; zonder keuze volgt het het niveau.
func TestChannelWantsDigests(t *testing.T) {
	daily := Message{Event: "daily", Level: "info"}
	weekly := Message{Event: "weekly", Level: "info"}
	remind := Message{Event: "remind", Level: "warning"}
	incident := Message{Event: "incident.opened", Level: "warning"}
	for _, tc := range []struct {
		name string
		c    Channel
		want [4]bool // daily, weekly, remind, incident
	}{
		{"alles", Channel{}, [4]bool{true, true, true, true}},
		{"kritiek", Channel{MinLevel: "critical"}, [4]bool{false, false, false, false}},
		{"kritiek plus overzicht", Channel{MinLevel: "critical", Digests: "always"}, [4]bool{true, true, false, false}},
		{"kritiek plus herinnering", Channel{MinLevel: "critical", Reminders: "always"}, [4]bool{false, false, true, false}},
		{"alles zonder overzicht", Channel{Digests: "never"}, [4]bool{false, false, true, true}},
		{"alles zonder herinnering", Channel{Reminders: "never"}, [4]bool{true, true, false, true}},
	} {
		got := [4]bool{tc.c.wants(daily), tc.c.wants(weekly), tc.c.wants(remind), tc.c.wants(incident)}
		if got != tc.want {
			t.Errorf("%s: %v, wil %v", tc.name, got, tc.want)
		}
	}
}
