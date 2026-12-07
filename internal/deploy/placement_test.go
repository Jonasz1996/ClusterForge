package deploy

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/proxmox"
	"github.com/Jonasz1996/clusterforge/internal/pvehost"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// 7/12: een keuze voor rol "node" bij een template met rol "relay" werd stil
// genegeerd.
func TestUnknownPlacement(t *testing.T) {
	nodes := []plannedNode{{Role: "relay", Index: 1}, {Role: "relay", Index: 2}}
	if err := unknownPlacement([]Placement{{Role: "relay", Index: 2, Host: "pve1"}}, nodes); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		pl   Placement
		want string
	}{
		{Placement{Role: "node", Index: 1, Host: "pve1"}, `kent de rol "node" niet; kies uit relay (1-2)`},
		{Placement{Role: "relay", Index: 3, Host: "pve1"}, "heeft maar 2 node(s)"},
	} {
		err := unknownPlacement([]Placement{c.pl}, nodes)
		var ve ValidationError
		if !errors.As(err, &ve) || ve.Field != "target.placement" || !strings.Contains(ve.Msg, c.want) {
			t.Errorf("%+v: %v", c.pl, err)
		}
	}
}

// 7/12: de echte reden waarom een host niet kan, niet "offline of heeft
// geen agent".
func TestHostUnusable(t *testing.T) {
	hosts := []proxmox.HostInfo{{Name: "elitedeskmini", Online: true}, {Name: "i9", Online: false}, {Name: "pve3", Online: true}}
	old := time.Now().Add(-5 * time.Minute)
	agents := map[string]pvehost.Host{
		"elitedeskmini": {PVENode: "elitedeskmini", Protocol: protocol.Version, HeartbeatAt: &old},
		"pve3":          {PVENode: "pve3", Online: true, Protocol: 1},
	}
	for name, want := range map[string]string{
		"onbekend":      "bestaat niet in deze Proxmox-koppeling",
		"i9":            "Proxmox meldt host i9 als offline",
		"elitedeskmini": "laatste hartslag 5m0s geleden",
		"pve3":          "is te oud",
	} {
		if got := hostUnusable(name, hosts, agents, true); !strings.Contains(got, want) {
			t.Errorf("%s: %q, wil %q", name, got, want)
		}
	}
	delete(agents, "elitedeskmini")
	if got := hostUnusable("elitedeskmini", hosts, agents, true); !strings.Contains(got, "geen agent") {
		t.Errorf("zonder agent: %q", got)
	}
}
