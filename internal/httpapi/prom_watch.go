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

// promUpdates schrijft per node de openstaande pakketupdates (samen en
// voor beveiliging) en of een herstart nodig is (backlog 150), zoals de
// pagina Updates ze toont. Een node waarvan de agent nog niets meldde,
// staat er niet in.
func (s *Server) promUpdates(ctx context.Context, m *promWriter) {
	if s.updates == nil {
		return
	}
	nodes, err := s.updates.Overview(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "metrics: updates", "err", err)
		return
	}
	m.help("clusterforge_updates_pending", "gauge", "Openstaande pakketupdates per node; kind=security telt alleen de beveiligingsupdates.")
	for _, n := range nodes {
		if n.Upgrades == nil {
			continue
		}
		l := map[string]string{"node": n.Hostname, "cluster": n.ClusterSlug}
		m.line("clusterforge_updates_pending", withLabel(l, "kind", "total"), float64(n.Upgrades.Total))
		m.line("clusterforge_updates_pending", withLabel(l, "kind", "security"), float64(n.Upgrades.Security))
	}
	m.help("clusterforge_node_reboot_required", "gauge", "1 als de node een herstart nodig heeft na een update.")
	for _, n := range nodes {
		if n.Upgrades == nil && !n.RebootRequired {
			continue
		}
		m.line("clusterforge_node_reboot_required", map[string]string{"node": n.Hostname, "cluster": n.ClusterSlug}, boolGauge(n.RebootRequired))
	}
}

// withLabel geeft een kopie van l met één label erbij.
func withLabel(l map[string]string, k, v string) map[string]string {
	out := make(map[string]string, len(l)+1)
	for a, b := range l {
		out[a] = b
	}
	out[k] = v
	return out
}
