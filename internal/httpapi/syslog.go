package httpapi

import (
	"errors"
	"net/http"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/syslogfwd"
)

// Logboek naar syslog (backlog 27): instellingen, stand en een testbericht.
// Alleen voor beheerders; de stand mag iedereen zien.

func (s *Server) syslogOff(w http.ResponseWriter) bool {
	if s.syslog == nil {
		writeError(w, http.StatusServiceUnavailable, "unavailable", "doorsturen naar syslog is niet beschikbaar")
		return true
	}
	return false
}

func (s *Server) getSyslog(w http.ResponseWriter, r *http.Request) {
	if s.syslogOff(w) {
		return
	}
	st, err := s.syslog.Get(r.Context())
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (s *Server) putSyslog(w http.ResponseWriter, r *http.Request) {
	p, ok := requireAdmin(w, r)
	if !ok || s.syslogOff(w) {
		return
	}
	var in syslogfwd.Settings
	if !decode(w, r, &in) {
		return
	}
	st, err := s.syslog.Update(r.Context(), events.User(p.User.ID), in)
	if s.syslogError(w, r, err) {
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (s *Server) testSyslog(w http.ResponseWriter, r *http.Request) {
	p, ok := requireAdmin(w, r)
	if !ok || s.syslogOff(w) {
		return
	}
	var in syslogfwd.Settings
	if !decode(w, r, &in) {
		return
	}
	err := s.syslog.Test(r.Context(), in, p.User.Username)
	var ve syslogfwd.ValidationError
	switch {
	case errors.As(err, &ve):
		writeError(w, http.StatusBadRequest, "invalid", ve.Msg)
	case err != nil:
		// Niet bereikbaar is geen fout van ClusterForge: de pagina toont het.
		writeJSON(w, http.StatusOK, map[string]any{"ok": false, "error": err.Error()})
	default:
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	}
}

func (s *Server) syslogError(w http.ResponseWriter, r *http.Request, err error) bool {
	var ve syslogfwd.ValidationError
	switch {
	case err == nil:
		return false
	case errors.As(err, &ve):
		writeError(w, http.StatusBadRequest, "invalid", ve.Msg)
	default:
		s.internalError(w, r, err)
	}
	return true
}
