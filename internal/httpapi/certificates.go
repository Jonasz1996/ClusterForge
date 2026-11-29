package httpapi

import (
	"net/http"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/Jonasz1996/clusterforge/internal/certs"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// GetCertificates geeft alle certificaten die ClusterForge kent.
func (s *Server) GetCertificates(w http.ResponseWriter, r *http.Request) {
	src, err := certs.Read(r.Context(), s.q, s.publish)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	ov := certs.Build(src, time.Now())
	out := gen.CertificateOverview{Items: make([]gen.CertificateItem, 0, len(ov.Items))}
	out.Counts.Expired = ov.Counts[certs.StatusExpired]
	out.Counts.Urgent = ov.Counts[certs.StatusUrgent]
	out.Counts.Soon = ov.Counts[certs.StatusSoon]
	out.Counts.Ok = ov.Counts[certs.StatusOK]
	out.Counts.Unknown = ov.Counts[certs.StatusUnknown]
	for _, it := range ov.Items {
		g := gen.CertificateItem{
			Source: gen.CertificateItemSource(it.Source), Name: it.Name, DnsNames: nonNil(it.DNSNames), Issuer: it.Issuer, Path: it.Path,
			Where: it.Where, NodeId: it.NodeID, NotAfter: it.NotAfter, Status: gen.CertificateItemStatus(it.Status), Days: it.Days,
			SelfSigned: it.SelfSigned, LetsEncrypt: it.LetsEncrypt, UsedBy: nonNil(it.UsedBy), SeenAt: it.SeenAt, Link: it.Link,
		}
		if c := it.Cluster; c != nil {
			g.Cluster = &struct {
				Environment string             `json:"environment"`
				Id          openapi_types.UUID `json:"id"`
				Name        string             `json:"name"`
				Slug        string             `json:"slug"`
			}{c.Environment, c.ID, c.Name, c.Slug}
		}
		out.Items = append(out.Items, g)
	}
	writeJSON(w, http.StatusOK, out)
}
