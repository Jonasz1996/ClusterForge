package httpapi

import (
	"context"
)

// promIncidents schrijft de open incidenten per ernst (backlog 131), zonder
// die van een failovertest. Elke ernst staat erin, ook met 0, zodat een
// alarm op "> 0" werkt.
func (s *Server) promIncidents(ctx context.Context, m *promWriter) {
	rows, err := s.pool.Query(ctx, `SELECT severity::text, count(*)::int FROM incidents
		WHERE status = 'open' AND NOT caused_by_test GROUP BY 1`)
	if err != nil {
		s.log.WarnContext(ctx, "metrics: incidenten", "err", err)
		return
	}
	c := map[string]int{"low": 0, "high": 0, "critical": 0}
	for rows.Next() {
		var sev string
		var n int
		if rows.Scan(&sev, &n) == nil {
			c[sev] = n
		}
	}
	rows.Close()
	if rows.Err() != nil {
		return
	}
	m.help("clusterforge_incidents_open", "gauge", "Open incidenten per ernst (zonder failovertests).")
	m.counts("incidents_open", "severity", c)
}
