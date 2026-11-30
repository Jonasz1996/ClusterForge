package publish

import (
	"context"
	"time"
)

// NPMCertUse is een certificaat in NPM met de proxy hosts die het
// gebruiken, voor het overzicht van alle certificaten.
type NPMCertUse struct {
	NPMCert
	// Hosts zijn de eerste domeinnamen van de hosts die het gebruiken.
	Hosts []string
	// Node is de NPM-node waar ClusterForge het las.
	Node string
}

// NPMCertificates geeft de certificaten zoals ClusterForge ze laatst in NPM
// las, met wanneer dat was. Zonder gelezen NPM is de lijst leeg.
func (s *Service) NPMCertificates(ctx context.Context) ([]NPMCertUse, time.Time, error) {
	var npm NPMRead
	at, _, err := s.read(ctx, "npm", &npm)
	if err != nil {
		return nil, time.Time{}, err
	}
	used := map[int][]string{}
	for _, h := range npm.Hosts {
		if id := h.CertID(); id > 0 && len(h.DomainNames) > 0 {
			used[id] = append(used[id], h.DomainNames[0])
		}
	}
	out := make([]NPMCertUse, 0, len(npm.Certs))
	for _, c := range npm.Certs {
		out = append(out, NPMCertUse{NPMCert: c, Hosts: used[c.ID], Node: npm.Hostname})
	}
	return out, at, nil
}
