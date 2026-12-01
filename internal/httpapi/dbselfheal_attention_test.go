package httpapi

import (
	"context"
	"testing"

	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// Backlog 357: MariaDB-nodes met een agent te oud voor het zelfherstel;
// een cluster met de stand off telt niet mee.
func TestDBSelfHealOldAgentAttention(t *testing.T) {
	e, _ := adminClient(t)
	ctx := context.Background()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := e.pool.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO clusters (slug, name, type, environment) VALUES ('zab', 'Zab', 'generic', 'prod'), ('uit', 'Uit', 'generic', 'lab')`)
	exec(`INSERT INTO nodes (hostname, cluster_id) VALUES
		('oud1', (SELECT id FROM clusters WHERE slug = 'zab')), ('nieuw1', (SELECT id FROM clusters WHERE slug = 'zab')),
		('uit1', (SELECT id FROM clusters WHERE slug = 'uit'))`)
	exec(`INSERT INTO db_servers (node_id, engine, running, synced_at) SELECT id, 'mariadb', true, now() FROM nodes WHERE hostname IN ('oud1', 'nieuw1', 'uit1')`)
	exec(`INSERT INTO agents (id, node_id, nkey_public, protocol_version)
		SELECT gen_random_uuid(), id, 'U' || hostname, CASE WHEN hostname = 'nieuw1' THEN $1 ELSE $1 - 1 END FROM nodes WHERE hostname IN ('oud1', 'nieuw1', 'uit1')`, protocol.StuckSince)
	exec(`INSERT INTO db_selfheal (cluster_id, mode) SELECT id, 'off' FROM clusters WHERE slug = 'uit'`)
	items := e.api.dbSelfHealOldAgentAttention(ctx)
	if len(items) != 1 || items[0].Count != 1 || items[0].Id != "db-selfheal-old-agent" || items[0].Detail != "oud1" {
		t.Fatalf("%+v", items)
	}
}
