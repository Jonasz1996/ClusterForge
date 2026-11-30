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

// promJobs schrijft de taken per stand (backlog 132): wat nu wacht of
// loopt, en wat de voorbije 24 uur mislukte of lukte.
func (s *Server) promJobs(ctx context.Context, m *promWriter) {
	var queued, running, failed, ok int
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FILTER (WHERE status = 'queued')::int, count(*) FILTER (WHERE status = 'running')::int,
			count(*) FILTER (WHERE status = 'failed' AND finished_at >= now() - interval '24 hours')::int,
			count(*) FILTER (WHERE status = 'succeeded' AND finished_at >= now() - interval '24 hours')::int
		FROM jobs WHERE status IN ('queued', 'running') OR finished_at >= now() - interval '24 hours'`).Scan(&queued, &running, &failed, &ok); err != nil {
		s.log.WarnContext(ctx, "metrics: taken", "err", err)
		return
	}
	m.help("clusterforge_jobs", "gauge", "Taken die nu wachten of lopen.")
	m.counts("jobs", "status", map[string]int{"queued": queued, "running": running})
	m.help("clusterforge_jobs_finished_24h", "gauge", "Taken die de voorbije 24 uur afliepen, per uitkomst.")
	m.counts("jobs_finished_24h", "status", map[string]int{"failed": failed, "succeeded": ok})
}
