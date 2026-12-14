# Documentatie

Wat waar staat. De [handleiding](handleiding.md) legt uit wat ClusterForge doet en hoe je het gebruikt (Engels: [README](../README.md) en de documentatiesite: de Engels/Nederlandse pagina's `*.md`/`*.nl.md` in deze map, zie `mkdocs.yml`); hier staan de aparte handleidingen en de ontwerpen.

## Installeren en bijwerken

- [ClusterForge installeren in een Debian-LXC op Proxmox](install-proxmox-lxc.md): ook back-up, herstel en bijwerken van ClusterForge zelf.
- [Agents werken zichzelf bij](design/agent-zelfupdate.md).
- [Recepten bijwerken en terugdraaien](recepten-bijwerken.md): versie, back-up per recept, snapshot vooraf en terugzetten.

## Aanmelden

- [Aanmelden: lokaal, 2FA en Authentik](aanmelden.md): de lokale login blijft altijd, Authentik koppelen en ontkoppelen, accounts beheren.

## Meldingen

- [Meldingen](meldingen.md): kanalen, wat een melding geeft, bundelen, stille uren, ruis en dempen.

## Gegevens naar buiten

| Waarheen | Pagina | Wat |
| --- | --- | --- |
| Prometheus | [prometheus.md](prometheus.md) | `/api/v1/metrics`, token, scrape-job en voorbeeldalarmen |
| Power BI en Excel | [powerbi.md](powerbi.md) | `/api/v1/data`: alle tabellen met hun kolommen |
| Grafana | [grafana.md](grafana.md) | dezelfde tabellen via Infinity, met een klaar dashboard: [grafana-dashboard.json](grafana-dashboard.json) |
| Een AI buiten ClusterForge | [design/ai-ollama.md](design/ai-ollama.md#de-ai-api-apiaiv1) | `/api/ai/v1`: lezen zonder geheimen, tools met JSON-schema, acties als voorstel |

In ClusterForge zelf staat alles ook onder **Instellingen → API**: de metrieken, de tabellen, de alarmen per groep en de tokens.

## Runbooks

- [Het mediaplatform in het cluster](runbooks/media-platform.md).

## Ontwerpen

Per fase het technisch ontwerp zoals het gebouwd werd. Wat sindsdien veranderde, staat in de README en in `BACKLOG.md`.

- [Ontwerp MVP fase 1](design/mvp-fase-1.md)
- [Ontwerp fase 2](design/fase-2.md)
- [Ontwerp fase 3](design/fase-3.md)
- [Ontwerp fase 5: een database per app](design/fase-5.md)
- [Ontwerp fase 6: cronjobs en bestandssync](design/fase-6.md)
- [Ontwerp fase 7: zelfherstel](design/fase-7.md)
- [Fase 9: clusters samenstellen met recepten](design/fase9-recepten.md)
- [Fase 10: updates en eigen commando's via de agents](design/fase10-updates-commandos.md)
- [Fase 11: Nginx Proxy Manager als HA-cluster](design/fase11-npm-cluster.md)
- [Fase 12: Home Assistant als HA-cluster](design/fase12-home-assistant.md)
- [Fase 13: Authentik als HA-cluster](design/fase13-authentik.md)
- [Fase 14: CrowdSec via ClusterForge](design/fase14-crowdsec.md)
- [Fase 15: apt en Docker automatisch en clusterbewust bijwerken](design/fase15-automatisch-bijwerken.md)
- [Fase 16: firewall per node via de agents](design/fase16-firewall.md)
- [Fase 17: agent op de Proxmox-hosts en volledig automatisch uitrollen](design/fase17-proxmox-agent.md)
- [Fase 18: VaultX als HA-cluster](design/fase18-vaultx.md)
- [Fase 19: cssthema als HA-cluster](design/fase19-cssthema.md)
- [Fase 21: Docker-stacks](design/fase21-docker-stacks.md)
- [Fase 22: de homepage als HA-cluster](design/fase22-homepage.md)
- [Fase 23: logs bekijken, filteren en vergelijken](design/fase23-logs.md)
- [Fase 25: SOC-dashboard](design/fase25-soc.md)
- [Fase 26: Proxmox volledig beheren vanuit ClusterForge](design/fase26-proxmox-volledig.md)
- [Fase 27: kwetsbaarheden en verharding van het eigen netwerk](design/fase27-security.md)
- [Fase 29: het eigen mediaplatform beter beheren](design/fase29-media-platform.md)
- [Fase 33: Zabbix-monitoring in dashboards](design/fase33-zabbix-dashboards.md)
- [Fase 34: OPNsense-firewallcluster volledig beheren](design/fase34-opnsense.md)
- [Fase 35: Nginx Proxy Manager en Authentik automatisch beheren](design/fase35-npm-authentik.md)
- [Fase 36: Homepage-API v2, alle info per app via ClusterForge](design/fase36-homepage-api-v2.md)
- [Fase 37: TrueNAS volledig beheren via de agent](design/fase37-truenas.md)
- [Fase 38: ClusterForge koppelen met AI-verslag](design/fase38-aiverslag.md)
- [Fase 39: verkeer van NPM, logins van Authentik, naast CrowdSec](design/fase39-npm-authentik-verkeer.md)
- [Fase 40: OPNsense volledig en automatisch beheren](design/fase40-opnsense-automatisch.md)
- [Fase 41: een leek beheert een hele cluster vanuit de GUI](design/fase41-leekvriendelijk.md)
- [Fase 44: RustDesk-server als HA-cluster](design/fase44-rustdesk.md)
- [Fase 45: ClusterForge zelf bijwerken en clusteren](design/fase45-clusterforge-zelf.md)
- [Fase 47: CrowdSec zonder cloud](design/fase47-blocklists.md)
- [Fase 49: Scannen, uitzonderingen en eigenaarschap (publicatie)](design/fase49-scannen.md)
- [AI-assistent en AI-scan met het lokale model, de AI-API en Toegang tot Ollama](design/ai-ollama.md)
- [Agents werken zichzelf bij](design/agent-zelfupdate.md)
- [Pagina's van de apps naar cssthema](design/cssthema-paginas.md)
- [Ontwerp fase 4: Kubernetes](design/kubernetes.md)
- [Inloggen via Authentik (OIDC)](design/oidc-authentik.md)
- [Zabbix-UI vervangen: gap-analyse](design/zabbix-ui-vervangen-gap-analyse.md)
