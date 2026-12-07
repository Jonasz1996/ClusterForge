package mailrelay

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/deploy"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/templates"
)

// ntfy op de Postfix-relay (template 1.1.0, plugin ntfy): de stand per node
// en de knop die de meldingen van ClusterForge erheen laat gaan.

// NtfyCtl is het script van ntfy op de nodes.
const NtfyCtl = "/usr/local/lib/clusterforge/ntfy-ctl.sh"

// Specs leest de gewenste staat en de geheimen van een cluster.
type Specs interface {
	Desired(ctx context.Context, clusterID uuid.UUID) (*deploy.Desired, error)
	OpenSecrets(ctx context.Context, clusterID uuid.UUID, names []string) (map[string]string, error)
}

// Notifier zet de meldingen van ClusterForge.
type Notifier interface {
	UseNtfy(ctx context.Context, actor events.Actor, userID *uuid.UUID, name, base, token, topic string, replace bool) ([]string, error)
	Test(ctx context.Context, channel string) (map[string]string, error)
}

// NtfyInfo is wat de kaart ntfy toont.
type NtfyInfo struct {
	// Available: de template van het cluster kent ntfy (1.1.0 of later).
	Available bool `json:"available"`
	// On: de parameter ntfy staat aan.
	On bool `json:"on"`
	// URL is waar de app ntfy opent; Internal waar ClusterForge naartoe
	// stuurt (het VIP).
	URL      string `json:"url"`
	Internal string `json:"internal"`
	Topic    string `json:"topic"`
	User     string `json:"user"`
}

func (s *Service) ntfyParams(ctx context.Context, cluster uuid.UUID) (NtfyInfo, *deploy.Desired, error) {
	var info NtfyInfo
	if s.Specs == nil {
		return info, nil, ErrNotFound
	}
	d, err := s.Specs.Desired(ctx, cluster)
	if err != nil {
		return info, nil, err
	}
	if d.Template.Name != Template {
		return info, nil, ErrNotFound
	}
	p := d.Spec.Params
	str := func(k string) string {
		if v, ok := p[k]; ok && v != nil {
			return fmt.Sprint(v)
		}
		return ""
	}
	_, info.Available = d.Template.Param("ntfy")
	info.On = str("ntfy") == "true"
	info.Internal = "http://" + str("vip")
	info.URL = info.Internal
	if u := str("ntfy_public_url"); u != "" {
		info.URL = u
	}
	info.Topic, info.User = str("ntfy_topic"), str("ntfy_user")
	return info, d, nil
}

// NtfyInfo geeft de instellingen van ntfy op het cluster.
func (s *Service) NtfyInfo(ctx context.Context, cluster uuid.UUID) (NtfyInfo, error) {
	info, _, err := s.ntfyParams(ctx, cluster)
	return info, err
}

// UseNtfy laat de meldingen van ClusterForge naar de ntfy van het cluster
// gaan en stuurt een testmelding. Geeft per kanaal de fout van de test
// ("" is gelukt).
func (s *Service) UseNtfy(ctx context.Context, actor events.Actor, userID *uuid.UUID, cluster uuid.UUID, replace bool) (map[string]string, error) {
	info, d, err := s.ntfyParams(ctx, cluster)
	if err != nil {
		return nil, err
	}
	if !info.Available {
		return nil, &FieldError{"de template van dit cluster heeft nog geen ntfy: zet de versie op 1.1.0 of later bij de parameters en kies Toepassen"}
	}
	if !info.On {
		return nil, &FieldError{"ntfy staat uit: zet de parameter ntfy aan en kies Toepassen"}
	}
	if s.Notify == nil {
		return nil, ErrNotFound
	}
	sec, err := s.Specs.OpenSecrets(ctx, cluster, []string{"ntfy_token"})
	if err != nil {
		return nil, err
	}
	name := "ntfy (" + d.Spec.Cluster.Name + ")"
	ids, err := s.Notify.UseNtfy(ctx, actor, userID, name, info.Internal, templates.NtfyToken(sec["ntfy_token"]), info.Topic, replace)
	if err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, id := range ids {
		res, err := s.Notify.Test(ctx, id)
		if err != nil {
			return nil, err
		}
		for k, v := range res {
			out[k] = strings.TrimSpace(v)
		}
	}
	return out, nil
}
