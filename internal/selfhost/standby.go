package selfhost

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// Incident 6/12: één CF-node viel weg en geen enkele andere nam het VIP
// over (server gefaald, 25 MB vrij geheugen). Niemand wist het vooraf. De
// bewaking vraagt daarom elke paar minuten aan elke node van het eigen
// cluster of hij de server kan overnemen (clusterforge-ctl.sh klaar) en
// geeft een alarm als een node dat niet kan, en een melding als het weer
// goed is. Een node die offline is, valt onder de gewone node-alarmen.

// Readiness is wat clusterforge-ctl.sh klaar over een node zegt.
type Readiness struct {
	Ready  bool
	Reason string
	MemMB  int
	Fixed  string
	VIP    bool
}

func parseReadiness(lines []string) (Readiness, bool) {
	var r Readiness
	seen := false
	for _, l := range lines {
		k, v, ok := strings.Cut(strings.TrimSpace(l), "=")
		if !ok {
			continue
		}
		switch k {
		case "klaar":
			r.Ready, seen = v == "1", true
		case "reden":
			r.Reason = v
		case "mem_mb":
			_, _ = fmt.Sscanf(v, "%d", &r.MemMB)
		case "hersteld":
			r.Fixed = v
		case "vip":
			r.VIP = v == "1"
		}
	}
	return r, seen
}

// standbyWatch onthoudt per node de laatste toestand, zodat een alarm maar
// één keer komt.
type standbyWatch struct {
	mu    sync.Mutex
	state map[uuid.UUID]string // "" = klaar, anders de reden
}

// WatchStandbys controleert om de every of elke node van het eigen cluster
// klaar staat. paused (alleen-lezen) slaat een ronde over.
func (s *Service) WatchStandbys(ctx context.Context, every time.Duration, paused func() bool) {
	if s.Cluster == "" {
		return
	}
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
		if paused != nil && paused() {
			continue
		}
		if err := s.CheckStandbys(ctx); err != nil {
			s.log.Debug("standby-controle", "err", err)
		}
	}
}

// CheckStandbys doet één ronde.
func (s *Service) CheckStandbys(ctx context.Context) error {
	cluster, err := s.ownCluster(ctx)
	if err != nil {
		return err
	}
	agents, err := s.agents(ctx)
	if err != nil {
		return err
	}
	for _, a := range agents {
		if a.Cluster == nil || *a.Cluster != cluster || !a.Online || isScanner(a) {
			continue
		}
		c := &capture{}
		rctx, cancel := context.WithTimeout(ctx, 60*time.Second)
		spec := protocol.RunSpec{ID: "cf-klaar-" + uuid.NewString(), Kind: protocol.RunScript, Title: "klaar voor overname", Script: ctl("klaar"), TimeoutSeconds: 30}
		res, err := s.Run.DoWith(rctx, c, &memState{}, a.NodeID, spec)
		cancel()
		if err != nil {
			continue
		}
		r, ok := parseReadiness(c.lines)
		if !ok || res.State != protocol.RunOK {
			// Oude template zonder klaar, of de run faalde: geen oordeel.
			continue
		}
		s.noteReadiness(ctx, cluster, a.NodeID, a.Hostname, r)
	}
	return nil
}

func (s *Service) noteReadiness(ctx context.Context, cluster, node uuid.UUID, host string, r Readiness) {
	s.standby.mu.Lock()
	if s.standby.state == nil {
		s.standby.state = map[uuid.UUID]string{}
	}
	prev, known := s.standby.state[node]
	cur := ""
	if !r.Ready {
		cur = r.Reason
		if cur == "" {
			cur = "onbekend"
		}
	}
	s.standby.state[node] = cur
	s.standby.mu.Unlock()

	payload := map[string]any{"hostname": host, "node_id": node.String(), "reason": cur, "mem_mb": r.MemMB, "vip": r.VIP}
	if r.Fixed != "" {
		payload["fixed"] = r.Fixed
		s.write(ctx, cluster, "clusterforge.standby_fixed", payload)
	}
	switch {
	case cur != "" && (!known || prev != cur):
		s.write(ctx, cluster, "clusterforge.standby_not_ready", payload)
	case cur == "" && known && prev != "":
		s.write(ctx, cluster, "clusterforge.standby_ready", payload)
	}
}

func (s *Service) write(ctx context.Context, cluster uuid.UUID, action string, payload map[string]any) {
	if s.standbyHook != nil {
		s.standbyHook(action)
	}
	if s.ev == nil {
		return
	}
	if err := s.ev.Write(context.WithoutCancel(ctx), nil, events.Event{
		Actor: events.System(), SubjectType: "node", SubjectID: fmt.Sprint(payload["node_id"]), ClusterID: &cluster, Action: action, Payload: payload,
	}); err != nil {
		s.log.Warn("logboek schrijven mislukt", "err", err)
	}
}
