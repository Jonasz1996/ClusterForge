package httpapi

import (
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// haproxyAttention (backlog 30): servers in een HAProxy-backend die DOWN
// zijn door een time-out of een geweigerde verbinding; rood als een hele
// backend plat ligt.
func (s *Server) haproxyAttention() []gen.AttentionItem {
	if s.haproxy == nil {
		return nil
	}
	probs := s.haproxy.Problems()
	if len(probs) == 0 {
		return nil
	}
	var parts []string
	red := false
	href := "/nodes"
	for _, p := range probs {
		check := ""
		if p.Check != "" {
			check = ", " + p.Check
		}
		line := p.Server + " in " + p.Backend + " op " + p.Hostname + " (" + p.Status + check + ")"
		if p.BackendDown {
			line = "backend " + p.Backend + " op " + p.Hostname + " helemaal plat: " + p.Server + " " + p.Status + check
			red = true
		}
		parts = append(parts, line)
	}
	if len(probs) == 1 {
		href = "/nodes/detail?id=" + probs[0].NodeID.String()
	}
	tone := gen.AttentionItemToneAmber
	if red {
		tone = gen.AttentionItemToneRed
	}
	help := "HAProxy stuurt geen verkeer meer naar deze servers: de controle liep in een time-out (L7TOUT, L4TOUT) of de verbinding werd geweigerd (L4CON). " +
		"Kijk op die server of de dienst draait en antwoordt (bij Patroni: curl -s localhost:8008/health). Servers die met opzet DOWN staan omdat ze geen primary zijn, of in onderhoud (MAINT), staan hier niet."
	return []gen.AttentionItem{{
		Id: "haproxy-backend", Tone: tone, Count: len(probs), Href: href,
		Title:  plural(len(probs), "HAProxy-server staat", "HAProxy-servers staan") + " DOWN",
		Detail: names(parts), Help: &help,
	}}
}
