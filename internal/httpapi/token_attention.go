package httpapi

import (
	"context"
	"strconv"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// UnusedAfter: een sleutel die zo lang niet gebruikt is, staat in Wat moet
// ik doen (backlog 38). Niets wordt vanzelf ingetrokken.
const UnusedAfter = 90 * 24 * time.Hour

// unusedTokenAttention: API-tokens en importsleutels die al 90 dagen niet
// gebruikt zijn (of nooit, en minstens 90 dagen oud). Verlopen tokens
// tellen niet: die werken al niet meer.
func (s *Server) unusedTokenAttention(ctx context.Context) []gen.AttentionItem {
	var out []gen.AttentionItem
	for _, k := range []struct {
		id, table, what, many, href string
	}{
		{"api-tokens-unused", "api_tokens", "API-token", "API-tokens", "/instellingen#dashboard-api"},
		{"import-tokens-unused", "security_import_tokens", "importsleutel", "importsleutels", "/kwetsbaarheden/scans"},
	} {
		rows, err := s.pool.Query(ctx, `SELECT name, last_used_at, created_at FROM `+k.table+`
			WHERE coalesce(last_used_at, created_at) < now() - $1::interval AND (expires_at IS NULL OR expires_at > now())
			ORDER BY coalesce(last_used_at, created_at)`, strconv.Itoa(int(UnusedAfter.Hours()))+" hours")
		if err != nil {
			s.log.WarnContext(ctx, "ongebruikte sleutels lezen", "table", k.table, "err", err)
			continue
		}
		var list []string
		for rows.Next() {
			var name string
			var used *time.Time
			var created time.Time
			if err := rows.Scan(&name, &used, &created); err != nil {
				s.log.WarnContext(ctx, "ongebruikte sleutels lezen", "table", k.table, "err", err)
				break
			}
			if used == nil {
				list = append(list, name+" (nooit gebruikt)")
			} else {
				list = append(list, name+" (laatst "+used.Local().Format("2/1/2006")+")")
			}
		}
		rows.Close()
		if len(list) == 0 {
			continue
		}
		out = append(out, gen.AttentionItem{Id: k.id, Tone: gen.AttentionItemToneAmber, Count: len(list), Href: k.href,
			Title:  plural(len(list), k.what, k.many) + " al 90 dagen niet gebruikt",
			Detail: names(list),
			Help: ptr("Een sleutel die niemand gebruikt, is alleen nog een risico als hij uitlekt. Trek hem in als hij niet meer nodig is; " +
				"ClusterForge trekt nooit zelf iets in. Wordt hij nog gebruikt, maar zelden, zet deze regel dan weg.")})
	}
	return out
}
