package httpapi

import (
	"context"
)

// promLogins schrijft de logins van de voorbije 24 uur per uitkomst
// (backlog 138): gelukt, mislukt en vanaf een nieuw adres. Elke uitkomst
// staat erin, ook met 0, zodat een alarm op een stijging werkt.
func (s *Server) promLogins(ctx context.Context, m *promWriter) {
	var ok, failed, newIP int
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FILTER (WHERE action = 'auth.login')::int,
			count(*) FILTER (WHERE action = 'auth.login_failed')::int,
			count(*) FILTER (WHERE action = 'auth.login_new_ip' AND coalesce(payload->>'first', '') <> 'true')::int
		FROM events WHERE action IN ('auth.login', 'auth.login_failed', 'auth.login_new_ip') AND ts >= now() - interval '24 hours'`).Scan(&ok, &failed, &newIP); err != nil {
		s.log.WarnContext(ctx, "metrics: logins", "err", err)
		return
	}
	m.help("clusterforge_logins_24h", "gauge", "Logins de voorbije 24 uur per uitkomst (new_ip: vanaf een nog onbekend adres, de eerste login niet meegeteld).")
	m.counts("logins_24h", "outcome", map[string]int{"success": ok, "failed": failed, "new_ip": newIP})
}
