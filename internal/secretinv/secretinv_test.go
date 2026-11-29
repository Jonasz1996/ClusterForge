package secretinv

import (
	"context"
	"testing"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/store/storetest"
)

// TestList: elk geheim staat erin met zijn onderdeel; wat met een andere
// sleutel versleuteld is komt eerst, en een oud token valt op.
func TestList(t *testing.T) {
	pool := storetest.DB(t)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	exec(`INSERT INTO proxmox_connections (id, name, api_url, token_id, token_secret_enc, key_id, tls_fingerprint, updated_at)
		VALUES (gen_random_uuid(), 'pve', 'https://pve:8006', 'cf@pve!cf', '\x00', 'oud', '', $1)`, now.AddDate(-2, 0, 0))
	exec(`INSERT INTO clusters (slug, name, type, environment) VALUES ('web', 'Web', 'generic', 'prod')`)
	exec(`INSERT INTO secrets (cluster_id, name, value_enc, key_id) SELECT id, 'vrrp_pass', '\x00', 'nu' FROM clusters`)

	items, err := List(ctx, pool, "nu", now)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 {
		t.Fatalf("items: %+v", items)
	}
	if p := items[0]; p.Area != "Proxmox" || p.Status != StatusOtherKey || !p.Old || p.Link != "/proxmox" {
		t.Errorf("proxmox: %+v", p)
	}
	if c := items[1]; c.Name != "vrrp_pass" || c.Cluster != "Web" || c.Status != StatusOK || c.Old || c.ClusterID == nil {
		t.Errorf("cluster: %+v", c)
	}
	items, _ = List(ctx, pool, "", now)
	if items[0].Status != StatusNoKey {
		t.Errorf("zonder sleutel: %+v", items[0])
	}
}
