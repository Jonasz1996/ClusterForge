package httpapi

import (
	"context"

	"github.com/Jonasz1996/clusterforge/internal/databases"
)

// promDatabases schrijft per database (cluster of losse server) de
// toestand zoals Databases ze toont, en per server of hij in orde is en
// hoeveel verbindingen hij heeft (backlog 161). Een groep waarvan geen
// enkele server te lezen was, staat er als unknown in.
func (s *Server) promDatabases(ctx context.Context, m *promWriter) {
	if s.databases == nil {
		return
	}
	groups, err := s.databases.Overview(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "metrics: databases", "err", err)
		return
	}
	name := func(g databases.Group) string {
		if g.ClusterSlug != "" {
			return g.ClusterSlug
		}
		if len(g.Servers) > 0 {
			return g.Servers[0].Hostname
		}
		return ""
	}
	m.help("clusterforge_database_health", "gauge", "1 voor de toestand van elke database (ok, warning, down, unknown); een alarm op health=\"down\" == 1.")
	for _, g := range groups {
		for _, h := range []string{databases.HealthOK, databases.HealthWarning, databases.HealthDown, databases.HealthUnknown} {
			m.line("clusterforge_database_health", map[string]string{"database": name(g), "engine": g.Engine, "health": h}, boolGauge(g.Health == h))
		}
	}
	m.help("clusterforge_database_server_ok", "gauge", "1 als de databaseserver in orde is (Galera Synced, replica bij, primary schrijfbaar).")
	for _, g := range groups {
		for _, srv := range g.Servers {
			if srv.ErrorKind != "" {
				continue
			}
			m.line("clusterforge_database_server_ok", map[string]string{"database": name(g), "engine": g.Engine, "node": srv.Hostname, "role": srv.Role}, boolGauge(srv.OK))
		}
	}
	m.help("clusterforge_database_server_connections", "gauge", "Verbindingen per databaseserver; max= het maximum dat de server toelaat.")
	for _, g := range groups {
		for _, srv := range g.Servers {
			if srv.ErrorKind != "" {
				continue
			}
			l := map[string]string{"database": name(g), "engine": g.Engine, "node": srv.Hostname}
			m.line("clusterforge_database_server_connections", withLabel(l, "kind", "used"), float64(srv.Connections))
			if srv.MaxConnections > 0 {
				m.line("clusterforge_database_server_connections", withLabel(l, "kind", "max"), float64(srv.MaxConnections))
			}
		}
	}
}
