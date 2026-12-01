package httpapi

import (
	"context"
	"strings"
	"testing"
)

// Backlog 301: actieve beheerders zonder 2FA; kijkers en uitgeschakelde
// accounts tellen niet.
func TestAdminNo2FAAttention(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if _, err := e.pool.Exec(ctx, `UPDATE users SET totp_enabled_at = now()`); err != nil {
		t.Fatal(err)
	}
	if items := e.api.adminNo2FAAttention(ctx); len(items) != 0 {
		t.Fatalf("iedereen met 2FA: %+v", items)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO users (username, password_hash, role) VALUES ('zonder', 'x', 'admin'), ('kijker', 'x', 'viewer')`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `INSERT INTO users (username, password_hash, role, disabled_at) VALUES ('weg', 'x', 'admin', now())`); err != nil {
		t.Fatal(err)
	}
	items := e.api.adminNo2FAAttention(ctx)
	if len(items) != 1 || items[0].Id != "admins-no-2fa" || items[0].Count != 1 || items[0].Detail != "zonder" || !strings.Contains(items[0].Title, "1 beheerder heeft") {
		t.Fatalf("%+v", items)
	}
}
