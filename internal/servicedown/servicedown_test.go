package servicedown

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
)

func TestList(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	q := store.New(pool)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	conn := uuid.New()
	exec(`INSERT INTO proxmox_connections (id, name, api_url, token_id, token_secret_enc, key_id) VALUES ($1, 'I9', 'https://i9:8006', 't', 'x', 'k')`, conn)
	exec(`INSERT INTO clusters (slug, name, type, environment, status) VALUES ('media', 'Media', 'generic', 'prod', 'down'), ('web', 'Web', 'generic', 'prod', 'healthy')`)
	old := time.Now().Add(-time.Hour)
	guest := func(vmid int, typ, status string, onboot bool, since time.Time) {
		t.Helper()
		exec(`INSERT INTO proxmox_resources (connection_id, pve_id, type, pve_node, vmid, name, status, data, synced_at, status_since)
			VALUES ($1, $2, $3, 'i9', $4, $5, $6, '{}', now(), $7)`, conn, fmt.Sprintf("%s/%d", typ, vmid), typ, vmid, fmt.Sprintf("ct%d", vmid), status, since)
		exec(`INSERT INTO proxmox_guest_config (connection_id, vmid, onboot, read_at) VALUES ($1, $2, $3, now())`, conn, vmid, onboot)
	}
	guest(101, "lxc", "stopped", true, old)         // telt
	guest(102, "lxc", "stopped", false, old)        // geen onboot
	guest(103, "lxc", "running", true, old)         // draait
	guest(104, "qemu", "stopped", true, time.Now()) // pas gestopt
	guest(105, "lxc", "stopped", true, old)         // node in onderhoud
	exec(`INSERT INTO nodes (hostname, role, proxmox_id, pve_vmid, lifecycle) VALUES ('onderhoud', 'node', $1, 105, 'maintenance')`, conn)

	items, err := List(ctx, q, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 {
		t.Fatalf("items: %+v", items)
	}
	if items[0].Kind != KindCluster || items[0].Title != "Cluster Media ligt plat" {
		t.Fatalf("cluster: %+v", items[0])
	}
	g := items[1]
	if g.Kind != KindGuest || g.Guest == nil || g.Guest.VMID != 101 || g.Guest.ConnectionID != conn || g.Key == "" {
		t.Fatalf("container: %+v", g)
	}
}

// TestStatusSince: de sync houdt het moment van de laatste statuswissel bij.
func TestStatusSince(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	q := store.New(pool)
	conn := uuid.New()
	if _, err := pool.Exec(ctx, `INSERT INTO proxmox_connections (id, name, api_url, token_id, token_secret_enc, key_id) VALUES ($1, 'I9', 'https://i9:8006', 't', 'x', 'k')`, conn); err != nil {
		t.Fatal(err)
	}
	vmid := int32(200)
	upsert := func(status string, at time.Time) {
		t.Helper()
		var err error
		q.UpsertProxmoxResource(ctx, []store.UpsertProxmoxResourceParams{{ConnectionID: conn, PveID: "lxc/200", Type: "lxc", PveNode: "i9",
			Vmid: &vmid, Name: "ct", Status: status, Data: []byte("{}"), SyncedAt: at}}).Exec(func(_ int, e error) {
			if e != nil {
				err = e
			}
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	since := func() time.Time {
		var s time.Time
		_ = pool.QueryRow(ctx, `SELECT status_since FROM proxmox_resources WHERE connection_id = $1`, conn).Scan(&s)
		return s
	}
	t0 := time.Now().Add(-time.Hour).Truncate(time.Second)
	upsert("running", t0)
	upsert("stopped", t0.Add(10*time.Minute))
	upsert("stopped", t0.Add(20*time.Minute))
	if got := since(); !got.Equal(t0.Add(10 * time.Minute)) {
		t.Fatalf("status_since = %s, wil %s", got, t0.Add(10*time.Minute))
	}
}
