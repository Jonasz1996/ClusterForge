package httpapi

import (
	"context"
	"net/http"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

// Opdracht Jonas 1/12: vastgelopen MariaDB herstellen, per cluster.
func TestDbSelfHeal(t *testing.T) {
	e, c := adminClient(t)
	ctx := context.Background()
	var cid string
	if err := e.pool.QueryRow(ctx, `INSERT INTO clusters (slug, name, type, environment) VALUES ('zb', 'Zabbix', 'generic', 'prod') RETURNING id::text`).Scan(&cid); err != nil {
		t.Fatal(err)
	}
	url := "/api/v1/clusters/" + cid + "/db-selfheal"
	var out struct {
		Mode string `json:"mode"`
	}
	if s := c.do("GET", url, nil, &out); s != http.StatusOK || out.Mode != "auto" {
		t.Fatalf("standaard: %d %+v", s, out)
	}
	e.createUser("kijker", "een-lang-wachtwoord", store.UserRoleViewer)
	v := e.client()
	if s, _, _ := v.login("kijker", "een-lang-wachtwoord", ""); s != http.StatusOK {
		t.Fatalf("login: %d", s)
	}
	if s := v.do("PUT", url, map[string]any{"mode": "off"}, nil); s != http.StatusForbidden {
		t.Fatalf("kijker: %d", s)
	}
	if s := c.do("PUT", url, map[string]any{"mode": "soms"}, nil); s != http.StatusBadRequest {
		t.Fatalf("onbekend: %d", s)
	}
	if s := c.do("PUT", url, map[string]any{"mode": "notify"}, &out); s != http.StatusOK || out.Mode != "notify" {
		t.Fatalf("zetten: %d %+v", s, out)
	}
	if s := c.do("GET", url, nil, &out); s != http.StatusOK || out.Mode != "notify" {
		t.Fatalf("lezen: %d %+v", s, out)
	}
	if s := c.do("GET", "/api/v1/clusters/00000000-0000-0000-0000-000000000000/db-selfheal", nil, nil); s != http.StatusNotFound {
		t.Fatalf("onbekend cluster: %d", s)
	}
	var n int
	_ = e.pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'cluster.db_selfheal_changed'`).Scan(&n)
	if n != 1 {
		t.Fatalf("logboek: %d", n)
	}
}
