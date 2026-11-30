package httpapi

import (
	"context"
)

// promNotify schrijft per meldingskanaal hoe de laatste aflevering afliep
// (backlog 115), zodat externe bewaking een kanaal ziet dat niet meer
// aflevert. Een kanaal zonder aflevering staat er niet in.
func (s *Server) promNotify(ctx context.Context, m *promWriter) {
	if s.notify == nil {
		return
	}
	st, err := s.notify.Settings(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "metrics: meldingen", "err", err)
		return
	}
	type row struct {
		labels map[string]string
		ok     bool
		fails  int
		at     float64
	}
	var rows []row
	for _, c := range st.Channels {
		cs, found := st.Status[c.ID]
		if !found || cs.At.IsZero() {
			continue
		}
		rows = append(rows, row{map[string]string{"channel": c.Name, "kind": c.Kind}, cs.OK, cs.Fails, float64(cs.At.Unix())})
	}
	if len(rows) == 0 {
		return
	}
	m.help("clusterforge_notify_channel_ok", "gauge", "1 als de laatste aflevering naar dit meldingskanaal lukte.")
	for _, r := range rows {
		m.line("clusterforge_notify_channel_ok", r.labels, boolGauge(r.ok))
	}
	m.help("clusterforge_notify_channel_failures", "gauge", "Afleveringen naar dit kanaal die na elkaar mislukten.")
	for _, r := range rows {
		m.line("clusterforge_notify_channel_failures", r.labels, float64(r.fails))
	}
	m.help("clusterforge_notify_channel_last_timestamp_seconds", "gauge", "Wanneer het laatst naar dit kanaal afgeleverd werd (Unix-tijd).")
	for _, r := range rows {
		m.line("clusterforge_notify_channel_last_timestamp_seconds", r.labels, r.at)
	}
}
