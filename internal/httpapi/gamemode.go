package httpapi

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/pvehost"
	"github.com/Jonasz1996/clusterforge/internal/store"
)

// Testronde 30/11, punt 13: spelmodus op een Proxmox-host. Buiten de
// OpenAPI-spec, zoals /auto-brakes; de webinterface typt de antwoorden in
// web/src/lib/gamemode.ts.

func (s *Server) ListGameModes(w http.ResponseWriter, r *http.Request) {
	list, err := s.pvehosts.ActiveGameModes(r.Context())
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": list})
}

func (s *Server) gameModeView(w http.ResponseWriter, r *http.Request) {
	if _, ok := requireAdmin(w, r); !ok {
		return
	}
	id, err := uuid.Parse(r.URL.Query().Get("node"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid", "geef een node")
		return
	}
	v, err := s.pvehosts.GameView(r.Context(), id)
	if err != nil {
		s.pveHostError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, v)
}

func jobIDs(jobs []store.Job) []string {
	ids := make([]string, len(jobs))
	for i, j := range jobs {
		ids[i] = j.ID.String()
	}
	return ids
}

func (s *Server) gameModeStart(w http.ResponseWriter, r *http.Request) {
	p, ok := requireAdmin(w, r)
	if !ok {
		return
	}
	var in struct {
		NodeID         uuid.UUID `json:"node_id"`
		VMIDs          []int     `json:"vmids"`
		Hours          int       `json:"hours"`
		AcceptDegraded bool      `json:"accept_degraded"`
	}
	if !decode(w, r, &in) {
		return
	}
	uid := p.User.ID
	m, jobs, err := s.pvehosts.StartGameMode(r.Context(), events.User(uid), &uid, pvehost.GameStart{NodeID: in.NodeID, VMIDs: in.VMIDs, Hours: in.Hours, AcceptDegraded: in.AcceptDegraded})
	if err != nil {
		s.pveHostError(w, r, err)
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"game_mode": m, "job_ids": jobIDs(jobs)})
}

func (s *Server) gameModeEnd(w http.ResponseWriter, r *http.Request) {
	p, ok := requireAdmin(w, r)
	if !ok {
		return
	}
	var in struct {
		NodeID uuid.UUID `json:"node_id"`
		Start  bool      `json:"start"`
	}
	if !decode(w, r, &in) {
		return
	}
	uid := p.User.ID
	jobs, err := s.pvehosts.EndGameMode(r.Context(), events.User(uid), &uid, in.NodeID, in.Start)
	if err != nil {
		s.pveHostError(w, r, err)
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"job_ids": jobIDs(jobs)})
}

// gameModeAttention: een lopende spelmodus staat op het overzicht, oranje
// zodra de gekozen tijd om is.
func (s *Server) gameModeAttention(ctx context.Context) []gen.AttentionItem {
	list, err := s.pvehosts.ActiveGameModes(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "spelmodus lezen", "err", err)
		return nil
	}
	now := time.Now()
	var out []gen.AttentionItem
	for _, m := range list {
		// Vóór de gekozen tijd is er niets te doen; de pagina toont hem.
		if now.Before(m.RemindAt) {
			continue
		}
		out = append(out, gen.AttentionItem{
			Id: "game-mode-" + m.NodeID.String(), Tone: gen.AttentionItemToneAmber, Count: len(m.VMIDs),
			Href:   "/proxmox/spelmodus?node=" + m.NodeID.String(),
			Title:  fmt.Sprintf("Spelmodus op %s loopt al %s; %s nog uit", m.Hostname, lockAge(now.Sub(m.StartedAt)), plural(len(m.VMIDs), "gast staat", "gasten staan")),
			Detail: vmids(m.VMIDs),
			Help:   ptr("Je zette deze gasten zelf uit met de spelmodus en de gekozen tijd is om. Ze tellen niet als dienst plat zolang de spelmodus loopt. Stop de spelmodus om ze weer te starten."),
		})
	}
	return out
}

func vmids(ids []int) string {
	out := make([]string, len(ids))
	for i, v := range ids {
		out[i] = strconv.Itoa(v)
	}
	return names(out)
}
