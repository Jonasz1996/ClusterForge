package httpapi

import (
	"fmt"
	"net/http"
	"slices"
	"sort"
	"strings"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/store"
)

// Backlog 45: de toestand van ClusterForge zelf in het Prometheus-formaat,
// voor een scraper van buiten (VictoriaMetrics, Prometheus, Zabbix).
// Alleen met een API-token dat de scope 'metrics' expliciet heeft en voor
// alle clusters geldt: de getallen gaan over het hele park.

// promMetrics schrijft de metrics als text/plain; version=0.0.4.
func (s *Server) promMetrics(w http.ResponseWriter, r *http.Request) {
	t, _ := r.Context().Value(dashboardTokenKey{}).(store.ApiToken)
	if len(t.ClusterIds) > 0 {
		writeError(w, http.StatusForbidden, "forbidden", "metrics vragen een token voor alle clusters")
		return
	}
	ctx := r.Context()
	clusters, err := s.q.ListClusters(ctx)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	nodeRows, err := s.q.ListNodes(ctx)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	event := int64(-1)
	if s.attnTTL > 0 {
		if id, err := s.q.MaxEventID(ctx); err == nil {
			event = id
		}
	}
	base, err := s.attnCache.get(s.attnTTL, event, func() ([]gen.AttentionItem, error) {
		return s.attentionBase(ctx)
	})
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	items := slices.Clone(base)
	if snoozed, err := s.snoozes(ctx); err == nil {
		items = withoutSnoozed(items, snoozed)
	}

	m := &promWriter{}
	m.help("clusterforge_build_info", "gauge", "Versie van de ClusterForge-server.")
	m.line("clusterforge_build_info", map[string]string{"version": s.version}, 1)

	m.help("clusterforge_clusters", "gauge", "Aantal clusters per status.")
	cs := map[string]int{}
	for _, c := range clusters {
		cs[c.Cluster.Status]++
	}
	m.counts("clusters", "status", cs)

	m.help("clusterforge_nodes", "gauge", "Aantal nodes per status en levensfase.")
	ns := map[[2]string]int{}
	for _, row := range nodeRows {
		n := toAPINode(nodeRow(row))
		ns[[2]string{string(n.Status), string(n.Lifecycle)}]++
	}
	keys := make([][2]string, 0, len(ns))
	for k := range ns {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i][0]+"\x00"+keys[i][1] < keys[j][0]+"\x00"+keys[j][1] })
	for _, k := range keys {
		m.line("clusterforge_nodes", map[string]string{"status": k[0], "lifecycle": k[1]}, float64(ns[k]))
	}

	m.help("clusterforge_attention_items", "gauge", "Lijnen in Wat moet ik doen per kleur (zonder wat weggezet is).")
	at := map[string]int{string(gen.AttentionItemToneRed): 0, string(gen.AttentionItemToneAmber): 0}
	for _, it := range items {
		at[string(it.Tone)]++
	}
	m.counts("attention_items", "tone", at)

	m.help("clusterforge_attention_item", "gauge", "Eén lijn uit Wat moet ik doen, met het aantal dingen erin.")
	sorted := slices.Clone(items)
	slices.SortFunc(sorted, func(a, b gen.AttentionItem) int { return strings.Compare(a.Id, b.Id) })
	for _, it := range sorted {
		m.line("clusterforge_attention_item", map[string]string{"id": it.Id, "tone": string(it.Tone)}, float64(it.Count))
	}

	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(m.b.String()))
}

type promWriter struct{ b strings.Builder }

func (m *promWriter) help(name, typ, help string) {
	fmt.Fprintf(&m.b, "# HELP %s %s\n# TYPE %s %s\n", name, help, name, typ)
}

// counts schrijft clusterforge_<name>{<label>="…"} per waarde, gesorteerd.
func (m *promWriter) counts(name, label string, c map[string]int) {
	keys := make([]string, 0, len(c))
	for k := range c {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		m.line("clusterforge_"+name, map[string]string{label: k}, float64(c[k]))
	}
}

func (m *promWriter) line(name string, labels map[string]string, v float64) {
	m.b.WriteString(name)
	if len(labels) > 0 {
		keys := make([]string, 0, len(labels))
		for k := range labels {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		m.b.WriteByte('{')
		for i, k := range keys {
			if i > 0 {
				m.b.WriteByte(',')
			}
			fmt.Fprintf(&m.b, `%s="%s"`, k, promEscape(labels[k]))
		}
		m.b.WriteByte('}')
	}
	fmt.Fprintf(&m.b, " %g\n", v)
}

// promEscape ontsnapt een labelwaarde zoals het tekstformaat het wil:
// alleen \\, \" en \n.
func promEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `"`, `\"`, "\n", `\n`).Replace(strings.ToValidUTF8(s, "?"))
}
