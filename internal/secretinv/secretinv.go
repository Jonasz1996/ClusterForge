// Package secretinv maakt de lijst van alle geheimen die ClusterForge
// bewaart (module 17, geheimenbeheer): waar ze staan, sinds wanneer, en of
// ze met de masterkey van nu te openen zijn. Het leest nooit een waarde: het
// kijkt alleen naar de sleutel-id naast elk versleuteld geheim.
package secretinv

import (
	"cmp"
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Status van een geheim.
const (
	// StatusOK: versleuteld met de masterkey van nu.
	StatusOK = "ok"
	// StatusOtherKey: met een andere masterkey versleuteld; ClusterForge
	// kan het niet meer openen tot je het opnieuw invult.
	StatusOtherKey = "other_key"
	// StatusNoKey: de server heeft geen masterkey, dus niets is te openen.
	StatusNoKey = "no_key"
)

// OldAfter is de leeftijd waarna een token van een koppeling als oud telt.
const OldAfter = 365 * 24 * time.Hour

// Item is één geheim, of een groep gelijke (zoals de PSK's van alle
// Zabbix-agents).
type Item struct {
	// Area is het onderdeel: Proxmox, GitOps, Publicatie …
	Area string
	Name string
	// What zegt wat het is: API-token, wachtwoord, PSK …
	What      string
	ClusterID *uuid.UUID
	Cluster   string
	// Count is hoeveel geheimen deze regel telt; 1 voor één.
	Count int
	// Other telt er hoeveel met een andere sleutel versleuteld zijn.
	Other  int
	Status string
	// Since is wanneer het (laatst) gezet werd; nul als onbekend.
	Since time.Time
	// Old: een token van een koppeling dat ouder is dan OldAfter.
	Old bool
	// Link is de pagina waar je het opnieuw invult of vernieuwt.
	Link string
}

// source is één query: elke rij geeft area, name, what, cluster_id,
// cluster, count, other (met een andere key_id dan $1), since.
type source struct {
	area, what, link string
	rotates          bool
	sql              string
}

var sources = []source{
	{"Proxmox", "API-token", "/proxmox", true, `SELECT name, NULL::uuid, '', 1, (key_id <> $1)::int, updated_at FROM proxmox_connections`},
	{"Clusters", "geheim uit de template", "/clusters", false, `SELECT s.name, c.id, c.name, 1, (s.key_id <> $1)::int, s.created_at
		FROM secrets s JOIN clusters c ON c.id = s.cluster_id`},
	{"GitOps", "GitHub-token", "/gitops", true, `SELECT owner || '/' || name, NULL::uuid, '', 1, (key_id <> $1)::int, updated_at FROM git_repos`},
	{"Documentatie", "GitHub-token", "/instellingen#documentatie-github", true, `SELECT owner || '/' || name, NULL::uuid, '', 1, (key_id <> $1)::int, updated_at FROM docs_targets`},
	{"Assistent", "API-sleutel van Anthropic", "/instellingen#assistent", true, `SELECT 'Assistent', NULL::uuid, '', 1, (key_id <> $1)::int, updated_at
		FROM assistant_settings WHERE api_key_enc IS NOT NULL`},
	{"Publicatie", "wachtwoord van Nginx Proxy Manager", "/instellingen#publicatie", false, `SELECT 'NPM', NULL::uuid, '', 1, (npm_key_id <> $1)::int, updated_at
		FROM publish_settings WHERE npm_secret_enc IS NOT NULL`},
	{"Publicatie", "API-token van Authentik", "/instellingen#publicatie", true, `SELECT 'Authentik', NULL::uuid, '', 1, (authentik_key_id <> $1)::int, updated_at
		FROM publish_settings WHERE authentik_token_enc IS NOT NULL`},
	{"Zabbix", "API-token", "/zabbix", true, `SELECT 'Zabbix-API', NULL::uuid, '', 1, (api_token_id <> $1)::int, updated_at
		FROM zabbix_agent_settings WHERE api_token_enc IS NOT NULL`},
	{"Zabbix", "PSK per agent", "/zabbix", false, `SELECT 'PSK''s van de agents', NULL::uuid, '', count(*)::int, count(*) FILTER (WHERE psk_key_id <> $1)::int,
		coalesce(min(psk_created_at), 'epoch') FROM zabbix_agent_nodes HAVING count(*) > 0`},
	{"Docker", "bestanden van een stack (.env)", "/docker", false, `SELECT d.name, c.id, c.name, 1, (d.files_key_id <> $1)::int, d.updated_at
		FROM docker_stacks d JOIN clusters c ON c.id = d.cluster_id`},
	{"CrowdSec", "enroll-sleutel van de Console", "/crowdsec", false, `SELECT 'Console', NULL::uuid, '', 1, (console_key_id <> $1)::int, updated_at
		FROM crowdsec_settings WHERE console_key_enc IS NOT NULL`},
	{"CrowdSec", "kanalen voor meldingen", "/crowdsec", false, `SELECT 'Meldingen', NULL::uuid, '', 1, (notify_key_id <> $1)::int, updated_at
		FROM crowdsec_settings WHERE notify_enc IS NOT NULL`},
}

// List leest alle geheimen. keyID is de sleutel-id van de masterkey van
// nu; leeg als de server er geen heeft.
func List(ctx context.Context, pool *pgxpool.Pool, keyID string, now time.Time) ([]Item, error) {
	var out []Item
	for _, src := range sources {
		rows, err := pool.Query(ctx, src.sql, keyID)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			it := Item{Area: src.area, What: src.what, Link: src.link}
			if err := rows.Scan(&it.Name, &it.ClusterID, &it.Cluster, &it.Count, &it.Other, &it.Since); err != nil {
				rows.Close()
				return nil, err
			}
			if it.Since.Unix() <= 0 {
				it.Since = time.Time{}
			}
			switch {
			case keyID == "":
				it.Status = StatusNoKey
			case it.Other > 0:
				it.Status = StatusOtherKey
			default:
				it.Status = StatusOK
			}
			it.Old = src.rotates && !it.Since.IsZero() && now.Sub(it.Since) > OldAfter
			if it.ClusterID != nil {
				it.Link = "/clusters/detail?id=" + it.ClusterID.String()
			}
			out = append(out, it)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}
	// Eerst wat niet te openen is, dan per onderdeel.
	rank := map[string]int{StatusOtherKey: 0, StatusNoKey: 1, StatusOK: 2}
	slices.SortStableFunc(out, func(a, b Item) int {
		return cmp.Or(cmp.Compare(rank[a.Status], rank[b.Status]), cmp.Compare(a.Area, b.Area), cmp.Compare(a.Cluster, b.Cluster), cmp.Compare(a.Name, b.Name))
	})
	return out, nil
}
