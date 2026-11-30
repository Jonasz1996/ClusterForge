// Package servicedown zegt wat er nu echt plat ligt (testronde 30/11): een
// cluster dat niet werkt of split-brain heeft, en VM's of containers die bij
// het opstarten horen te starten (onboot=1) maar al een kwartier uit staan.
// Het overzicht zet dit bovenaan in één rode balk en de meldingen sturen
// het als push, zodat echte uitval niet tussen de rest verdrinkt.
package servicedown

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

// GuestGrace is hoe lang een container met onboot=1 uit mag staan voor hij
// als plat telt: een herstart of een back-up in stopmodus duurt korter.
const GuestGrace = 15 * time.Minute

// Soorten.
const (
	KindCluster = "cluster"
	KindGuest   = "guest"
)

// Item is één ding dat plat ligt.
type Item struct {
	// Key is vast voor dezelfde storing, voor de meldingen.
	Key    string
	Kind   string
	Title  string
	Detail string
	Href   string
	// Lab: hoort bij een labcluster.
	Lab   bool
	Since *time.Time
	Guest *Guest
}

// Guest is de VM of container, om hem te kunnen starten.
type Guest struct {
	ConnectionID uuid.UUID
	Connection   string
	VMID         int
	Type         string
	Name         string
	Host         string
}

// List geeft wat nu plat ligt: clusters eerst, dan VM's en containers.
func List(ctx context.Context, q *store.Queries, now time.Time) ([]Item, error) {
	clusters, err := q.ListClusters(ctx)
	if err != nil {
		return nil, err
	}
	var out []Item
	for _, c := range clusters {
		cl := c.Cluster
		var title string
		switch cl.Status {
		case "down":
			title = "Cluster " + cl.Name + " ligt plat"
		case "split_brain":
			title = "Cluster " + cl.Name + " heeft split-brain (VIP op meer dan één node)"
		default:
			continue
		}
		out = append(out, Item{Key: "cluster:" + cl.ID.String(), Kind: KindCluster, Title: title,
			Href: "/clusters/detail?id=" + cl.ID.String(), Lab: cl.Environment == store.EnvironmentLab})
	}
	guests, err := q.ListStoppedOnbootGuests(ctx, now.Add(-GuestGrace))
	if err != nil {
		return nil, err
	}
	for _, g := range guests {
		if g.Vmid == nil {
			continue
		}
		what := "VM"
		if g.Type == "lxc" {
			what = "Container"
		}
		name := g.Name
		if g.NodeHostname != nil && *g.NodeHostname != "" {
			name = *g.NodeHostname
		}
		since := g.StatusSince
		it := Item{
			Key: fmt.Sprintf("guest:%s:%d", g.ConnectionID, *g.Vmid), Kind: KindGuest,
			Title:  fmt.Sprintf("%s %s (%d) staat uit, maar hoort bij het opstarten te starten", what, name, *g.Vmid),
			Detail: fmt.Sprintf("Op %s in %s, uit sinds %s", g.PveNode, g.ConnectionName, since.Local().Format("02/01 15:04")),
			Href:   "/proxmox/gasten", Since: &since,
			Lab: g.ClusterEnv.Valid && g.ClusterEnv.Environment == store.EnvironmentLab,
			Guest: &Guest{ConnectionID: g.ConnectionID, Connection: g.ConnectionName, VMID: int(*g.Vmid), Type: g.Type,
				Name: g.Name, Host: g.PveNode},
		}
		if g.ClusterName != nil && *g.ClusterName != "" {
			it.Detail += ", cluster " + *g.ClusterName
		}
		out = append(out, it)
	}
	return out, nil
}
