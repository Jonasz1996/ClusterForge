package httpapi

import (
	"context"
)

// promSecurity schrijft de open beveiligingsbevindingen per ernst
// (backlog 149); aanvaarde en opgeloste tellen niet. Elke ernst staat erin,
// ook met 0.
func (s *Server) promSecurity(ctx context.Context, m *promWriter) {
	rows, err := s.pool.Query(ctx, `SELECT severity, count(*)::int FROM security_findings WHERE status = 'open' GROUP BY 1`)
	if err != nil {
		s.log.WarnContext(ctx, "metrics: beveiliging", "err", err)
		return
	}
	c := map[string]int{"kritiek": 0, "hoog": 0, "middel": 0, "laag": 0, "info": 0}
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
	m.help("clusterforge_security_findings_open", "gauge", "Open beveiligingsbevindingen per ernst (kritiek, hoog, middel, laag, info); aanvaarde tellen niet.")
	m.counts("security_findings_open", "severity", c)
}
