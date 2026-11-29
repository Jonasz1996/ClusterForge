package httpapi

import (
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/internal/docs"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/store"
)

// maxRunbookNote is de langste eigen notitie in tekens; zo lang als een
// samenvatting, zodat SummaryText niets afknipt.
const maxRunbookNote = docs.MaxSummary

// GetRunbookNotes geeft de eigen notities in het draaiboek van een cluster:
// elk hoofdstuk dat er een kan hebben, ook zonder notitie.
func (s *Server) GetRunbookNotes(w http.ResponseWriter, r *http.Request, params gen.GetRunbookNotesParams) {
	ctx := r.Context()
	if _, err := s.q.GetCluster(ctx, params.Cluster); err != nil {
		s.runbookNoteError(w, r, err)
		return
	}
	s.writeRunbookNotes(w, r, http.StatusOK, params.Cluster)
}

// SetRunbookNote schrijft een eigen notitie of haalt ze weg met lege tekst,
// en schrijft de documentatie van het cluster meteen opnieuw.
func (s *Server) SetRunbookNote(w http.ResponseWriter, r *http.Request) {
	p, ok := requireAdmin(w, r)
	if !ok {
		return
	}
	var in gen.RunbookNoteInput
	if !decode(w, r, &in) {
		return
	}
	section := string(in.Section)
	if !docs.IsRunbookSection(section) {
		writeError(w, http.StatusBadRequest, "invalid_section", "dat hoofdstuk van het draaiboek kan geen notitie hebben")
		return
	}
	text := strings.TrimSpace(strings.ReplaceAll(in.Text, "\r\n", "\n"))
	if utf8.RuneCountInString(text) > maxRunbookNote {
		writeError(w, http.StatusBadRequest, "too_long", "een notitie is hoogstens 3000 tekens")
		return
	}
	title := ""
	for _, sec := range docs.RunbookSections {
		if sec.Key == section {
			title = sec.Title
		}
	}
	ctx := r.Context()
	id := in.Cluster
	changed := false
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := store.New(tx)
		cl, err := q.GetCluster(ctx, id)
		if err != nil {
			return err
		}
		old, err := q.GetRunbookNote(ctx, store.GetRunbookNoteParams{ClusterID: id, Section: section})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if old == text {
			return nil
		}
		action := "docs.note_updated"
		if text == "" {
			action = "docs.note_removed"
			if _, err := q.DeleteRunbookNote(ctx, store.DeleteRunbookNoteParams{ClusterID: id, Section: section}); err != nil {
				return err
			}
		} else {
			uid := p.User.ID
			if err := q.UpsertRunbookNote(ctx, store.UpsertRunbookNoteParams{
				ClusterID: id, Section: section, Text: text, UpdatedBy: &uid, UpdatedAt: time.Now(),
			}); err != nil {
				return err
			}
		}
		changed = true
		return s.ev.Write(ctx, q, events.Event{
			Actor: events.User(p.User.ID), SubjectType: "cluster", SubjectID: id.String(), ClusterID: &id,
			Action: action, Payload: map[string]any{"name": cl.Name, "section": section, "title": title},
		})
	})
	if err != nil {
		s.runbookNoteError(w, r, err)
		return
	}
	if changed {
		if _, err := s.docs.GenerateCluster(ctx, id, docs.CauseNote); err != nil {
			s.internalError(w, r, err)
			return
		}
	}
	s.writeRunbookNotes(w, r, http.StatusOK, id)
}

func (s *Server) writeRunbookNotes(w http.ResponseWriter, r *http.Request, status int, id uuid.UUID) {
	rows, err := s.q.ListClusterRunbookNotes(r.Context(), id)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	out := gen.RunbookNotes{Sections: make([]gen.RunbookNote, 0, len(docs.RunbookSections))}
	for _, sec := range docs.RunbookSections {
		n := gen.RunbookNote{Section: gen.RunbookNoteSection(sec.Key), Title: sec.Title}
		for _, row := range rows {
			if row.Section == sec.Key {
				n.Text = row.Text
				n.UpdatedAt = &row.UpdatedAt
				n.UpdatedBy = &row.Username
			}
		}
		out.Sections = append(out.Sections, n)
	}
	writeJSON(w, status, out)
}

func (s *Server) runbookNoteError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "not_found", "dat cluster bestaat niet")
		return
	}
	s.internalError(w, r, err)
}
