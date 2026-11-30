package httpapi

import (
	"context"
	"testing"
)

// Backlog 128: de eerste login vanaf een adres geeft één regel; nog eens
// vanaf hetzelfde adres niet meer, een ander adres wel.
func TestLoginNewIP(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	count := func(first string) (n int) {
		t.Helper()
		if err := e.pool.QueryRow(ctx, `SELECT count(*) FROM events WHERE action = 'auth.login_new_ip' AND payload->>'first' = $1`, first).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if n := count("true"); n != 1 {
		t.Fatalf("eerste login: %d", n)
	}
	e.client().login("admin", "een-lang-wachtwoord", "")
	if n := count("true") + count("false"); n != 1 {
		t.Fatalf("zelfde adres: %d", n)
	}
	var id string
	if err := e.pool.QueryRow(ctx, `UPDATE users SET known_ips = '{198.51.100.7}' RETURNING id`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	e.client().login("admin", "een-lang-wachtwoord", "")
	if n := count("false"); n != 1 {
		t.Fatalf("ander adres: %d", n)
	}
	var known []string
	if err := e.pool.QueryRow(ctx, `SELECT known_ips FROM users WHERE id = $1`, id).Scan(&known); err != nil || len(known) != 2 {
		t.Fatalf("gekend: %v %v", known, err)
	}
}
