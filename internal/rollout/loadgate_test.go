package rollout

import (
	"strings"
	"testing"
)

// Bug 7/12: relay-02 (LXC, 1 CPU) wachtte op "load 24.1", de load van de
// Proxmox-host.
func TestLoadGateVerdict(t *testing.T) {
	p := func(v float64) *float64 { return &v }
	cases := []struct {
		name string
		g    gateLoad
		ok   bool
		msg  string
	}{
		{"vm onder last", gateLoad{load: 24.1, cpus: 1}, false, "relay-02 heeft load 24.1 op 1 CPU's; wachten"},
		{"vm rustig", gateLoad{load: 1.5, cpus: 1}, true, ""},
		{"ct zonder meting (oude agent)", gateLoad{load: 24.1, cpus: 1, container: true}, true, "de load-gate slaat over"},
		{"ct rustig, host druk", gateLoad{load: 24.1, cpus: 1, container: true, pressure: p(0.4)}, true, ""},
		{"host met D-state-load maar rustige CPU (Z2mini)", gateLoad{load: 23, cpus: 6, pressure: p(1.2)}, true, ""},
		{"host met echte CPU-druk", gateLoad{load: 23, cpus: 6, pressure: p(72)}, false, "relay-02 heeft CPU-druk 72 %; wachten"},
		{"ct zelf druk", gateLoad{load: 0.1, cpus: 1, container: true, pressure: p(87)}, false, "CPU-druk 87 % in de eigen cgroup"},
	}
	for _, c := range cases {
		ok, msg := c.g.verdict("relay-02")
		if ok != c.ok || (c.msg == "" && msg != "") || !strings.Contains(msg, c.msg) {
			t.Errorf("%s: %v %q", c.name, ok, msg)
		}
	}
	if !containerVirt["lxc"] || containerVirt["kvm"] || containerVirt[""] {
		t.Error("containerVirt")
	}
}
