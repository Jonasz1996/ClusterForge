# ClusterForge

**Eén webinterface om klassieke Linux-HA-clusters te beheren, bewaken, uit te rollen en te onderhouden** — Proxmox, Debian/Ubuntu, Keepalived, gedeelde databases (Galera, Patroni), Docker en cronclusters — zonder je homelab of klein datacenter om te bouwen tot Kubernetes.

[English](README.md) · [Documentatie](website/docs/index.nl.md) · [Wijzigingen](CHANGELOG.md) · [Beveiliging](SECURITY.md)

> **Stand:** vóór 1.0. ClusterForge beheert elke dag een echt homelab, maar API's en templates kunnen nog veranderen tussen kleine versies. Lees de [wijzigingen](CHANGELOG.md) voor je bijwerkt.

![ClusterForge demo](website/docs/assets/screenshots/demo.gif)

| Overzicht | Clusters |
|---|---|
| ![Overzicht](website/docs/assets/screenshots/overview.nl.png) | ![Clusters](website/docs/assets/screenshots/clusters.nl.png) |
| **Nodes** | **Over & updates** |
| ![Nodes](website/docs/assets/screenshots/nodes.nl.png) | ![Over & updates](website/docs/assets/screenshots/about-updates.nl.png) |

<sub>De schermafbeeldingen tonen verzonnen demogegevens (`web/demo`), geen echte omgeving.</sub>

## Waarom ClusterForge

De meeste HA-opstellingen buiten Kubernetes zijn een hoop zelfgeschreven keepalived-configs, databasereplica's en cronjobs. ClusterForge brengt ze samen:

- **Inventaris en gezondheid**: clusters, nodes, VIP's en diensten met een score en de reden achter elke waarschuwing.
- **Templates en uitrollen**: PostgreSQL (Patroni), MariaDB (Galera), Nginx, Docker, cron en je eigen applicaties, op Proxmox-VM's of containers.
- **Drift en GitOps**: zie wat afwijkt van de template, bekijk een plan en pas het node per node toe met de VIP-eigenaar als laatste.
- **Failover- en back-uptests**: keepalived stoppen en meten hoe snel het VIP verhuist; een back-up terugzetten in een sandbox en controleren.
- **What broke**: per incident een tijdlijn van wijzigingen, symptomen en waarschijnlijke oorzaken.
- **Beveiliging**: CrowdSec, firewall per node, kwetsbaarhedenscans, logboek.
- **Een kleine agent** op elke node (metrics, commando's, status) in plaats van overal SSH.
- **Plugins**: elke functie buiten de kern kun je uitzetten; er draait dan niets van.
- **Meertalig**: Engels en Nederlands, per gebruiker, met vertaalbestanden.

## Snel starten

Nodig: een Linux-VM of -container met Docker en de Compose-plugin, 2 GB RAM, 10 GB schijf.

```sh
curl -fsSL https://github.com/Jonasz1996/ClusterForge/releases/latest/download/install.sh | sudo CF_LANGUAGE=nl sh
```

Maak daarna het eerste beheerdersaccount en open `http://127.0.0.1:8080` (met `CF_BIND=0.0.0.0` luistert het op je LAN):

```sh
cd /opt/clusterforge && sudo docker compose exec server clusterforge-server admin create
```

Zet ClusterForge achter een reverse proxy met TLS en zet `CF_SECURE_COOKIES=true` in `/opt/clusterforge/.env`. Bewaar een kopie van `.env` buiten de machine: daarin staat `CF_MASTER_KEY`, die de opgeslagen geheimen versleutelt.

## Bijwerken

- **In de webinterface:** Instellingen → Over & updates toont nieuwe releases met hun notes en werkt bij met één klik: eerst een back-up van de database en de configuratie, dan het nieuwe image, een gezondheidscontrole en automatisch terugdraaien als de nieuwe versie niet gezond wordt.
- **Op de commandoregel:**
  ```sh
  curl -fsSL https://github.com/Jonasz1996/ClusterForge/releases/latest/download/install.sh | sudo sh -s -- update
  ```
- **ClusterForge als eigen HA-cluster:** bijwerken rolt node per node via Instellingen → ClusterForge zelf.

## Privacy

ClusterForge heeft **geen telemetrie**. Het maakt alleen verbinding naar buiten voor wat je zelf instelt (Proxmox, je Git-repository, meldingen en, alleen met een release-URL, een anonieme check op nieuwe releases). Zie [Privacy](website/docs/privacy.nl.md).

## Documentatie

- [Installatie](website/docs/install.nl.md) · [Configuratie](website/docs/configuration.nl.md) · [Back-up en terugzetten](website/docs/backup.nl.md) · [Bijwerken](website/docs/update.nl.md) · [Veelgestelde vragen](website/docs/faq.nl.md)
- De volledige handleiding: [docs/handleiding.md](docs/handleiding.md)

## Bijdragen en steun

Fouten en ideeën zijn welkom via [issues](../../issues/new/choose). Lees eerst [CONTRIBUTING.md](CONTRIBUTING.md), en meld beveiligingsproblemen privé zoals in [SECURITY.md](SECURITY.md).

Wil je patches, nieuwe functies en nieuwe projecten blijven krijgen? Trakteer me dan op een koffie (link bij Instellingen → Over & updates).

## Licentie

ClusterForge is vrije software onder de [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). Je mag het gebruiken, aanpassen en delen; bied je een aangepaste versie via een netwerk aan anderen aan, dan publiceer je je wijzigingen onder dezelfde licentie.
