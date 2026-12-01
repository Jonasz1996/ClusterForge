package httpapi

import (
	"context"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// dbSelfHealOldAgentAttention (backlog 357): een MariaDB-node waar het
// zelfherstel aan staat, maar waarvan de agent te oud is. ClusterForge
// slaat die node dan stil over.
func (s *Server) dbSelfHealOldAgentAttention(ctx context.Context) []gen.AttentionItem {
	rows, err := s.pool.Query(ctx, `SELECT n.hostname FROM db_servers d
		JOIN nodes n ON n.id = d.node_id
		JOIN agents a ON a.node_id = n.id AND a.revoked_at IS NULL
		LEFT JOIN db_selfheal h ON h.cluster_id = n.cluster_id
		WHERE d.engine = 'mariadb' AND a.protocol_version < $1 AND coalesce(h.mode, 'auto') <> 'off'
		ORDER BY lower(n.hostname)`, protocol.StuckSince)
	if err != nil {
		s.log.WarnContext(ctx, "MariaDB-nodes zonder zelfherstel lezen", "err", err)
		return nil
	}
	defer rows.Close()
	var list []string
	for rows.Next() {
		var h string
		if err := rows.Scan(&h); err != nil {
			return nil
		}
		list = append(list, h)
	}
	if rows.Err() != nil || len(list) == 0 {
		return nil
	}
	help := "Het zelfherstel van een vastgelopen MariaDB (vastgelopen query afbreken, veilig herstarten, mariadb-upgrade na een start) " +
		"heeft een recente agent nodig. Werk de agents bij op Nodes met Agents bijwerken (vink Ook productie aan voor productieclusters)."
	return []gen.AttentionItem{{Id: "db-selfheal-old-agent", Tone: gen.AttentionItemToneAmber, Count: len(list), Href: "/nodes",
		Title: plural(len(list), "MariaDB-node heeft", "MariaDB-nodes hebben") + " geen zelfherstel: de agent is te oud", Detail: names(list), Help: &help}}
}
