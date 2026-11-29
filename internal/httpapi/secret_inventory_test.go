package httpapi

import (
	"context"
	"net/http"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

// TestSecretInventory: een geheim met een andere masterkey valt op; een
// kijker ziet de lijst niet.
func TestSecretInventory(t *testing.T) {
	e, c := adminClient(t)
	e.createUser("kijker", "een-lang-wachtwoord", store.UserRoleViewer)
	viewer := e.client()
	viewer.login("kijker", "een-lang-wachtwoord", "")
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `INSERT INTO clusters (slug, name, type, environment) VALUES ('web', 'Web', 'generic', 'prod')`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO secrets (cluster_id, name, value_enc, key_id) SELECT id, 'vrrp_pass', '\x00', 'andere' FROM clusters`); err != nil {
		t.Fatal(err)
	}
	if s := viewer.do("GET", "/api/v1/secrets", nil, nil); s != http.StatusForbidden {
		t.Fatalf("kijker: %d", s)
	}
	var inv struct {
		MasterKey bool `json:"master_key"`
		OtherKey  int  `json:"other_key"`
		Items     []struct {
			Area, Name, Status string
			Cluster            *string
		} `json:"items"`
	}
	if s := c.do("GET", "/api/v1/secrets", nil, &inv); s != http.StatusOK || inv.OtherKey != 1 || len(inv.Items) == 0 ||
		inv.Items[0].Name != "vrrp_pass" || inv.Items[0].Status != "other_key" || inv.Items[0].Cluster == nil || *inv.Items[0].Cluster != "Web" {
		t.Fatalf("geheimen: %d %+v", s, inv)
	}
}
