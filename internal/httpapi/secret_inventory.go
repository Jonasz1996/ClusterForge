package httpapi

import (
	"net/http"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/secretinv"
	"github.com/Jonasz1996/clusterforge/internal/secrets"
)

// GetSecretInventory geeft alle geheimen die ClusterForge bewaart, zonder
// waarde: waar, sinds wanneer, en of de masterkey van nu ze opent.
func (s *Server) GetSecretInventory(w http.ResponseWriter, r *http.Request) {
	if _, ok := requireAdmin(w, r); !ok {
		return
	}
	keyID := ""
	if len(s.cfg.MasterKey) > 0 {
		if b, err := secrets.New(s.cfg.MasterKey); err == nil {
			keyID = b.KeyID
		}
	}
	items, err := secretinv.List(r.Context(), s.pool, keyID, time.Now())
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	out := gen.SecretInventory{MasterKey: keyID != "", Items: make([]gen.SecretInventoryItem, 0, len(items))}
	for _, it := range items {
		g := gen.SecretInventoryItem{
			Area: it.Area, Name: it.Name, What: it.What, ClusterId: it.ClusterID, Count: it.Count, Other: it.Other,
			Status: gen.SecretInventoryItemStatus(it.Status), Old: it.Old, Link: it.Link,
		}
		if it.Cluster != "" {
			g.Cluster = &it.Cluster
		}
		if !it.Since.IsZero() {
			g.Since = &it.Since
		}
		if it.Status == secretinv.StatusOtherKey {
			out.OtherKey += it.Other
		}
		if it.Old {
			out.Old++
		}
		out.Items = append(out.Items, g)
	}
	writeJSON(w, http.StatusOK, out)
}
