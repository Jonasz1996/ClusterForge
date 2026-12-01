package httpapi

import (
	"errors"
	"net/http"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/mailrelay"
)

// Testlijst 3, N30: de Postfix-relay op de pagina van het cluster.

func (s *Server) mailrelayError(w http.ResponseWriter, r *http.Request, err error) {
	var fe *mailrelay.FieldError
	switch {
	case errors.As(err, &fe):
		writeError(w, http.StatusBadRequest, "validation", fe.Msg)
	case errors.Is(err, mailrelay.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", err.Error())
	default:
		s.internalError(w, r, err)
	}
}

func (s *Server) mailrelayAvailable(w http.ResponseWriter) bool {
	if s.mailrelay == nil {
		writeError(w, http.StatusNotFound, "not_found", "niet beschikbaar")
		return false
	}
	return true
}

func (s *Server) GetMailRelayStatus(w http.ResponseWriter, r *http.Request, id uuid.UUID, params gen.GetMailRelayStatusParams) {
	if !s.mailrelayAvailable(w) {
		return
	}
	fresh := params.Fresh != nil && string(*params.Fresh) == "1"
	st, err := s.mailrelay.Status(r.Context(), id, fresh)
	if err != nil {
		s.mailrelayError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"nodes": st})
}

func (s *Server) SendMailRelayTestMail(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	p, ok := requireAdmin(w, r)
	if !ok {
		return
	}
	if !s.mailrelayAvailable(w) {
		return
	}
	var in struct {
		To string `json:"to"`
	}
	if !decode(w, r, &in) {
		return
	}
	j, err := s.mailrelay.TestMail(r.Context(), events.User(p.User.ID), id, in.To)
	if err != nil {
		s.mailrelayError(w, r, err)
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"job_id": j.ID})
}
