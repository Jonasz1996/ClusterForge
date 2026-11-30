package httpapi

import (
	"context"
	"strings"
	"testing"
	"time"
)

// TestDailyWeek: een certificaat dat binnen een week verloopt, staat in
// het dagoverzicht (backlog 56).
func TestDailyWeek(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	if got := e.api.dailyWeek(ctx, time.Now()); len(got) != 0 {
		t.Fatalf("leeg: %v", got)
	}
	var nodeID string
	if err := e.pool.QueryRow(ctx, `INSERT INTO nodes (hostname, role) VALUES ('web-01', 'node') RETURNING id`).Scan(&nodeID); err != nil {
		t.Fatal(err)
	}
	after := time.Now().Add(3*24*time.Hour + time.Hour).UTC().Format(time.RFC3339)
	facts := `{"certificates":[{"path":"/a.pem","subject":"eigen.example.be","dns_names":["eigen.example.be"],"issuer":"Eigen CA","not_after":"` + after + `"}]}`
	if _, err := e.pool.Exec(ctx, `INSERT INTO node_facts (node_id, hash, facts, collected_at) VALUES ($1, 'x', $2, now())`, nodeID, facts); err != nil {
		t.Fatal(err)
	}
	got := e.api.dailyWeek(ctx, time.Now())
	if len(got) != 1 || !strings.Contains(got[0], "certificaat verloopt: eigen.example.be (3 dagen)") {
		t.Fatalf("%v", got)
	}
}
