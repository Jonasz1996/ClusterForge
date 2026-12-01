package httpapi

import (
	"context"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// adminNo2FAAttention (backlog 301): actieve beheerders zonder
// tweestapsverificatie. Alleen tonen; ClusterForge verandert niets aan een
// account.
func (s *Server) adminNo2FAAttention(ctx context.Context) []gen.AttentionItem {
	rows, err := s.pool.Query(ctx, `SELECT username FROM users
		WHERE disabled_at IS NULL AND role = 'admin' AND totp_enabled_at IS NULL ORDER BY lower(username)`)
	if err != nil {
		s.log.WarnContext(ctx, "beheerders zonder 2FA lezen", "err", err)
		return nil
	}
	defer rows.Close()
	var list []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			s.log.WarnContext(ctx, "beheerders zonder 2FA lezen", "err", err)
			return nil
		}
		list = append(list, name)
	}
	if len(list) == 0 {
		return nil
	}
	return []gen.AttentionItem{{
		Id: "admins-no-2fa", Tone: gen.AttentionItemToneAmber, Count: len(list), Href: "/instellingen#accounts",
		Title:  plural(len(list), "beheerder heeft", "beheerders hebben") + " geen tweestapsverificatie",
		Detail: names(list),
		Help: ptr("Een beheerder zonder 2FA meldt lokaal aan met alleen een wachtwoord. Wie het account gebruikt, zet 2FA aan bij Instellingen → Tweestapsverificatie. " +
			"Een koppeling met Authentik vervangt dat niet: de lokale login blijft altijd werken. Instellingen → Accounts toont wie 2FA heeft."),
	}}
}
