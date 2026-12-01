package httpapi

import (
	"context"
	"net/http"
	"testing"

	"github.com/Jonasz1996/clusterforge/internal/store"
)

// Backlog 327: een break-glass-account.
func TestSetAccountBreakGlass(t *testing.T) {
	e, c := adminClient(t)
	ctx := context.Background()
	e.createUser("nood", "een-lang-wachtwoord", store.UserRoleViewer)
	var noodID, adminID string
	_ = e.pool.QueryRow(ctx, `SELECT id::text FROM users WHERE username = 'nood'`).Scan(&noodID)
	_ = e.pool.QueryRow(ctx, `SELECT id::text FROM users WHERE username = 'admin'`).Scan(&adminID)
	url := "/api/v1/auth/accounts/" + noodID + "/break-glass"
	body := map[string]any{"break_glass": true, "password": "een-lang-wachtwoord"}
	var er apiErr
	if s := c.do("PUT", url, body, &er); s != http.StatusConflict || er.Code != "not_admin" {
		t.Fatalf("kijker als break-glass: %d %+v", s, er)
	}
	if s := c.do("PUT", "/api/v1/auth/accounts/"+adminID+"/break-glass", body, &er); s != http.StatusConflict || er.Code != "own_account" {
		t.Fatalf("eigen account: %d %+v", s, er)
	}
	if s := c.do("PUT", "/api/v1/auth/accounts/"+noodID+"/role", map[string]any{"role": "admin", "password": "een-lang-wachtwoord"}, &er); s != http.StatusNoContent {
		t.Fatalf("beheerder maken: %d %+v", s, er)
	}
	if s := c.do("PUT", url, body, &er); s != http.StatusNoContent {
		t.Fatalf("break-glass aan: %d %+v", s, er)
	}
	// Altijd beheerder en nooit gekoppeld: de database bewaakt het ook.
	if s := c.do("PUT", "/api/v1/auth/accounts/"+noodID+"/role", map[string]any{"role": "viewer", "password": "een-lang-wachtwoord"}, &er); s != http.StatusConflict || er.Code != "break_glass" {
		t.Fatalf("rol van break-glass: %d %+v", s, er)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE users SET oidc_issuer = 'x', oidc_subject = 'y' WHERE id = $1`, noodID); err == nil {
		t.Fatal("break-glass gekoppeld in de database")
	}
	var list struct {
		Items []struct {
			Username   string `json:"username"`
			BreakGlass bool   `json:"break_glass"`
		} `json:"items"`
	}
	c.do("GET", "/api/v1/auth/oidc/accounts", nil, &list)
	found := false
	for _, a := range list.Items {
		found = found || (a.Username == "nood" && a.BreakGlass)
	}
	if !found {
		t.Fatalf("lijst: %+v", list)
	}
	// Elke login met het account is een eigen gebeurtenis (kritieke melding).
	if s, _, _ := e.client().login("nood", "een-lang-wachtwoord", ""); s != http.StatusOK {
		t.Fatalf("login nood: %d", s)
	}
	var n int
	if err := e.pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'auth.break_glass_login' AND subject_id = $1`, noodID).Scan(&n); err != nil || n != 1 {
		t.Fatalf("break-glass-login: %d %v", n, err)
	}
	if s := c.do("PUT", url, map[string]any{"break_glass": false, "password": "een-lang-wachtwoord"}, &er); s != http.StatusNoContent {
		t.Fatalf("break-glass uit: %d %+v", s, er)
	}
}
