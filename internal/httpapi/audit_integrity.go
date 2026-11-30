package httpapi

import (
	"context"
	"fmt"
	"net/http"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// Backlog 75: de hashketen over het logboek. GET geeft de laatste uitkomst
// (de server kijkt elke dag na), POST kijkt nu na. Alleen voor beheerders.

func (s *Server) auditIntegrity(w http.ResponseWriter, r *http.Request) {
	if _, ok := requireAdmin(w, r); !ok {
		return
	}
	if s.seal == nil {
		writeError(w, http.StatusServiceUnavailable, "unavailable", "de hashketen staat niet aan op deze server")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"last": s.seal.Last()})
}

func (s *Server) checkAuditIntegrity(w http.ResponseWriter, r *http.Request) {
	if _, ok := requireAdmin(w, r); !ok {
		return
	}
	if s.seal == nil {
		writeError(w, http.StatusServiceUnavailable, "unavailable", "de hashketen staat niet aan op deze server")
		return
	}
	// Eerst zegelen wat al lang genoeg klaar is, zodat de uitkomst over
	// zoveel mogelijk regels gaat.
	if _, err := s.seal.Seal(r.Context()); err != nil {
		s.internalError(w, r, err)
		return
	}
	res, err := s.seal.Verify(r.Context())
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	s.attnCache.clear()
	writeJSON(w, http.StatusOK, map[string]any{"last": res})
}

// auditIntegrityAttention: een rode regel als de laatste controle iets
// vond. Een verwijderde of gewijzigde regel gebeurt niet per ongeluk.
func (s *Server) auditIntegrityAttention(context.Context) []gen.AttentionItem {
	if s.seal == nil {
		return nil
	}
	res := s.seal.Last()
	if res == nil || len(res.Problems) == 0 {
		return nil
	}
	n := len(res.Problems) + int(res.More)
	return []gen.AttentionItem{{Id: "audit-integrity", Tone: gen.AttentionItemToneRed, Count: n, Href: "/logboek",
		Title:  plural(n, "regel in het logboek is", "regels in het logboek zijn") + " gewijzigd of verwijderd",
		Detail: fmt.Sprintf("hashketen nagekeken op %s", res.CheckedAt.Local().Format("2/1 15:04")),
		Help: ptr("Het logboek is append-only; zo'n wijziging kan alleen iemand met beheerrechten op de database, die de beveiliging bewust " +
			"omzeilde. Open Logboek → Echtheid: daar staat welke regels. Bewaar een back-up van de database van nu, kijk na wie toegang heeft " +
			"tot de database-server, en vergelijk met een oudere back-up wat er stond.")}}
}
