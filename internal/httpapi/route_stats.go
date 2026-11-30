package httpapi

import (
	"fmt"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// Backlog 67: per route hoe vaak en hoe snel de API antwoordt, voor
// /metrics. Per route-patroon (niet per pad), zodat ids de reeksen niet
// opblazen. Streams en websockets tellen niet: die staan bewust lang open.

// routeBuckets zijn de grenzen van de histogram in seconden.
var routeBuckets = []float64{0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10}

type routeKey struct{ method, route, code string }

type routeHist struct {
	count   uint64
	sum     float64
	buckets []uint64 // per grens in routeBuckets, cumulatief bij het schrijven
}

type routeStats struct {
	mu sync.Mutex
	m  map[routeKey]*routeHist
}

func newRouteStats() *routeStats { return &routeStats{m: map[routeKey]*routeHist{}} }

func (rs *routeStats) observe(k routeKey, d time.Duration) {
	sec := d.Seconds()
	rs.mu.Lock()
	defer rs.mu.Unlock()
	h := rs.m[k]
	if h == nil {
		h = &routeHist{buckets: make([]uint64, len(routeBuckets))}
		rs.m[k] = h
	}
	h.count++
	h.sum += sec
	for i, b := range routeBuckets {
		if sec <= b {
			h.buckets[i]++
			break
		}
	}
}

// middleware meet elke API-aanvraag.
func (rs *routeStats) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/api/") ||
			strings.Contains(r.Header.Get("Accept"), "text/event-stream") ||
			strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
			next.ServeHTTP(w, r)
			return
		}
		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		start := time.Now()
		next.ServeHTTP(ww, r)
		route := ""
		if rc := chi.RouteContext(r.Context()); rc != nil {
			route = rc.RoutePattern()
		}
		if route == "" || route == "/*" || strings.HasSuffix(route, "/*") {
			route = "onbekend"
		}
		status := ww.Status()
		if status == 0 {
			status = http.StatusOK
		}
		rs.observe(routeKey{method: r.Method, route: route, code: fmt.Sprintf("%dxx", status/100)}, time.Since(start))
	})
}

// write schrijft de histogrammen in het Prometheus-formaat.
func (rs *routeStats) write(m *promWriter) {
	const name = "clusterforge_http_request_duration_seconds"
	m.help(name, "histogram", "Duur van de API-aanvragen per route, methode en statusklasse.")
	rs.mu.Lock()
	keys := make([]routeKey, 0, len(rs.m))
	for k := range rs.m {
		keys = append(keys, k)
	}
	snap := make(map[routeKey]routeHist, len(keys))
	for _, k := range keys {
		h := rs.m[k]
		snap[k] = routeHist{count: h.count, sum: h.sum, buckets: append([]uint64(nil), h.buckets...)}
	}
	rs.mu.Unlock()
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		if a.route != b.route {
			return a.route < b.route
		}
		if a.method != b.method {
			return a.method < b.method
		}
		return a.code < b.code
	})
	for _, k := range keys {
		h := snap[k]
		labels := func(extra ...string) map[string]string {
			l := map[string]string{"method": k.method, "route": k.route, "code": k.code}
			if len(extra) == 2 {
				l[extra[0]] = extra[1]
			}
			return l
		}
		var cum uint64
		for i, b := range routeBuckets {
			cum += h.buckets[i]
			m.line(name+"_bucket", labels("le", fmt.Sprintf("%g", b)), float64(cum))
		}
		m.line(name+"_bucket", labels("le", "+Inf"), float64(h.count))
		m.line(name+"_sum", labels(), h.sum)
		m.line(name+"_count", labels(), float64(h.count))
	}
}
