package httpapi

import (
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/internal/databases"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// GetDbSelfHeal: hoe ClusterForge een vastgelopen MariaDB in dit cluster
// behandelt (opdracht Jonas 1/12).
func (s *Server) GetDbSelfHeal(w http.ResponseWriter, r *http.Request, clusterID uuid.UUID) {
	ctx := r.Context()
	var exists bool
	if err := s.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM clusters WHERE id = $1)`, clusterID).Scan(&exists); err != nil {
		s.internalError(w, r, err)
		return
	}
	if !exists {
		writeError(w, http.StatusNotFound, "not_found", "cluster niet gevonden")
		return
	}
	mode, err := databases.SelfHealMode(ctx, s.pool, clusterID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, gen.DbSelfHeal{Mode: gen.DbSelfHealMode(mode)})
}

// SetDbSelfHeal zet de stand van een cluster (admin).
func (s *Server) SetDbSelfHeal(w http.ResponseWriter, r *http.Request, clusterID uuid.UUID) {
	p, ok := requireAdmin(w, r)
	if !ok {
		return
	}
	var in gen.SetDbSelfHealJSONRequestBody
	if !decode(w, r, &in) {
		return
	}
	mode := string(in.Mode)
	if mode != databases.SelfHealAuto && mode != databases.SelfHealNotify && mode != databases.SelfHealOff {
		writeError(w, http.StatusBadRequest, "validation", "kies auto, notify of off")
		return
	}
	err := s.databases.SetSelfHealMode(r.Context(), events.User(p.User.ID), clusterID, mode)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "not_found", "cluster niet gevonden")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, gen.DbSelfHeal{Mode: in.Mode})
}
