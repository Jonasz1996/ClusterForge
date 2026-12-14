# ClusterForge

ClusterForge is één webinterface om klassieke Linux-HA-clusters (Proxmox, Keepalived, Galera, Patroni, Docker en cron) te beheren, bewaken, uit te rollen en te onderhouden, zonder er Kubernetes van te maken.

**[Documentatie](https://docs.jbogaert.be/clusterforge/nl/)** · [💬 Vragen en ideeën](https://github.com/orgs/jbogaert-labs/discussions) · [☕ Trakteer me op een koffie](BMC_LINK)

## Installeren

**Linux:**

```sh
curl -fsSL https://docs.jbogaert.be/clusterforge/install.sh | CF_LANGUAGE=nl bash
```

**Windows** (PowerShell, Docker Desktop):

```powershell
$env:CF_LANGUAGE = 'nl'; irm https://docs.jbogaert.be/clusterforge/install.ps1 | iex
```

Het script controleert je machine, biedt aan Docker te installeren als het ontbreekt, schrijft `compose.yaml` en een `.env` met willekeurige geheimen, start ClusterForge en toont het adres. Dezelfde regel opnieuw uitvoeren werkt bij: je `.env` wordt nooit overschreven. Details en opties: [Installatie](https://docs.jbogaert.be/clusterforge/nl/install/).

## Vereisten

Gemeten op een verse installatie (Debian 13-LXC, in rust na het inrichten): ClusterForge gebruikt ongeveer **410 MB RAM** en **1,1 GB schijf** plus de container-images.

**Alleen de kern** (server, PostgreSQL, VictoriaMetrics, NATS; optionele onderdelen uit):

|  | Minimum | Aanbevolen |
| --- | --- | --- |
| CPU | 2 kernen, x86-64 (amd64) of ARM64 | 2–4 kernen |
| RAM | 1 GB | 2 GB |
| Schijf | 10 GB vrij | 20 GB op SSD |

**Met alles** (netwerkscannercontainer, alle plugins aan, veel nodes, 90 dagen metrics):

|  | Minimum | Aanbevolen |
| --- | --- | --- |
| CPU | 2 kernen | 4 kernen |
| RAM | 2 GB | 4 GB |
| Schijf | 20 GB vrij | 40 GB op SSD (meer als je metrics langer dan 90 dagen bewaart) |

| Software en netwerk | |
| --- | --- |
| Besturingssysteem | 64-bit Linux (Debian 12/13 of Ubuntu 24.04 LTS aangeraden), of Windows 10/11 met Docker Desktop (WSL 2) |
| Docker | Docker Engine met Docker Compose v2 (het Linux-script biedt aan Docker te installeren) |
| Poorten | 8080 (webinterface, achter een reverse proxy met TLS) en 4222 (agents) |

- **Windows:** Docker Desktop heeft zelf geheugen nodig: reken op minstens **4 GB** RAM in de pc (8 GB aanbevolen).
- **ClusterForge als eigen HA-cluster** (3 nodes): per node ongeveer hetzelfde als hierboven, plus 150–250 MB voor PostgreSQL/Patroni.
- **AI-plugins:** het model draait op je eigen Ollama-machine, niet op ClusterForge; RAM/VRAM hangt af van het model (ongeveer 0,5 GB voor qwen3:0.6b, 5–6 GB voor 8B-modellen).

> **Stand:** vóór 1.0. ClusterForge beheert elke dag een echt homelab, maar API's en templates kunnen nog veranderen tussen kleine versies. Lees de [wijzigingen](CHANGELOG.md) voor je bijwerkt.

![ClusterForge demo](docs/assets/screenshots/demo.gif)

| Overzicht | Clusters |
|---|---|
| ![Overzicht](docs/assets/screenshots/overview.nl.png) | ![Clusters](docs/assets/screenshots/clusters.nl.png) |
| **Nodes** | **Over & updates** |
| ![Nodes](docs/assets/screenshots/nodes.nl.png) | ![Over & updates](docs/assets/screenshots/about-updates.nl.png) |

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

## Na het installeren

Meld je aan met het beheerdersaccount dat het script maakte en stel tweestapsverificatie in (gevraagd bij de eerste aanmelding); installeer daarna de agent op een node (Nodes → Agent installeren) en koppel Proxmox (Instellingen → Proxmox-koppeling).

Zet ClusterForge achter een reverse proxy met TLS en zet `CF_SECURE_COOKIES=true` in `/opt/clusterforge/.env`. Bewaar een kopie van `.env` buiten de machine: daarin staat `CF_MASTER_KEY`, die de opgeslagen geheimen versleutelt. Liever met de hand, of zelf bouwen? Zie [Installatie](docs/install.nl.md).

## Bijwerken

- **In de webinterface:** Instellingen → Over & updates toont nieuwe releases met hun notes en werkt bij met één klik: eerst een back-up van de database en de configuratie, dan het nieuwe image, een gezondheidscontrole en automatisch terugdraaien als de nieuwe versie niet gezond wordt.
- **Op de commandoregel:** voer de installatieregel opnieuw uit (die maakt eerst een back-up van de database).
- **ClusterForge als eigen HA-cluster:** bijwerken rolt node per node via Instellingen → ClusterForge zelf.

## Privacy

ClusterForge heeft **geen telemetrie**. Het maakt alleen verbinding naar buiten voor wat je zelf instelt (Proxmox, je Git-repository, meldingen en, alleen met een release-URL, een anonieme check op nieuwe releases). Zie [Privacy](docs/privacy.nl.md).

## Documentatie

- Online: **https://docs.jbogaert.be/clusterforge/nl/** (Nederlands en Engels)
- In deze repository: [Installatie](docs/install.nl.md) · [Configuratie](docs/configuration.nl.md) · [Back-up en terugzetten](docs/backup.nl.md) · [Bijwerken](docs/updating.nl.md) · [Beveiliging](docs/security.nl.md) · [Veelgestelde vragen](docs/faq.nl.md)
- [English](README.md) · [Wijzigingen](CHANGELOG.md) · [Beveiligingsbeleid](SECURITY.md)
- De volledige handleiding: [docs/handleiding.md](docs/handleiding.md)

## Bijdragen en steun

Fouten en ideeën zijn welkom via [issues](../../issues/new/choose). Lees eerst [CONTRIBUTING.md](CONTRIBUTING.md), en meld beveiligingsproblemen privé zoals in [SECURITY.md](SECURITY.md).

Wil je patches, nieuwe functies en nieuwe projecten blijven krijgen? Trakteer me dan op een koffie (link bij Instellingen → Over & updates).

## Licentie

ClusterForge is vrije software onder de [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). Je mag het gebruiken, aanpassen en delen; bied je een aangepaste versie via een netwerk aan anderen aan, dan publiceer je je wijzigingen onder dezelfde licentie.

## Over dit project

Built by a sysadmin as a homelab hobby, developed with the help of AI (Claude) and tested daily on a multi-node Proxmox cluster.

Gebouwd door een systeembeheerder als homelabhobby, ontwikkeld met hulp van AI (Claude) en dagelijks getest op een Proxmox-cluster met meerdere nodes.
