# Lokale AI op één host (plugin lokale-ai, 13/12)

Opdracht Jonas 13/12: Lokale AI (repo `Jonasz1996/lokale-ai`, nu met de hand
op CT 151) als app in ClusterForge, op één standalone host (geen cluster, geen
VIP: SQLite, Ollama en de GPU op dezelfde host), samen met ModLab later op
dezelfde host. Specificatie: `docs/clusterforge.md` in de repo lokale-ai.

## Keuze: eigen template én onderdeel van modlab

Een node hoort in ClusterForge bij precies één cluster, en een rol is een
eigen node. Twee clusters (modlab en lokale-ai) kunnen dus niet dezelfde host
delen. Daarom:

| Wat | Waar |
| --- | --- |
| Template `lokale-ai` 1.0.0 | Lokale AI alleen op een host (rol `lokale-ai`, `count: 1`). |
| Template `modlab` 1.1.0 | ModLab 1.0.0 + parameter `lokale_ai` (standaard uit): dezelfde stappen voor Lokale AI op de ModLab-host. |
| Plugin `lokale-ai` (standaard **uit**) | `Templates: [lokale-ai]`; geheimen (`internal/lokaleai`, migratie `00254_lokale_ai`), API `/api/v1/lokale-ai`, pagina Apps → Lokale AI (EN/NL). Telt ook modlab-clusters met `lokale_ai: true`. |

Beide templates gebruiken **hetzelfde** script `lokale-ai-ctl.sh` en
`instellingen.env` (een test eist dat de bestanden gelijk zijn) en dezelfde
paden en parameternamen (`lai_*`, want modlab heeft al `port`). Een host kan
dus van de ene template naar de andere zonder herinstallatie. Dit vervangt
het plan "cf-modlab-ai" uit `modlab.md`.

## Installeren en bijwerken

* `lai_version` (Versie, `rebuild: true`, nooit latest, vanaf 0.2.3) →
  release `v<versie>`: `lokale-ai-bundle-<versie>.tar.gz` + `.sha256` van
  GitHub, controle met `sha256sum -c`, alleen paden onder
  `lokale-ai-<versie>/`. Bewaard in `/var/cache/cf-lokale-ai/<versie>`.
* `lai_git_ref` (optioneel): zolang de release er niet is, de broncode van
  die commit uit Git (pip van PyPI). De commit moet `lai_version` zijn.
* Daarna `deploy/install.sh --managed-by clusterforge --port <p>
  [--no-firewall] --set LAI_...` met alleen de **instellingen** (geen
  geheimen) uit `/etc/cf-lokale-ai/instellingen.env`. Een lege parameter
  staat er niet in: de waarde op de host blijft (belangrijk bij overname).
* `lai_firewall` standaard uit → `--no-firewall`: de firewall van de node
  beheert ClusterForge (catalogus `lokale-ai`: 8095 en 11435 alleen LAN).
* Vóór een versiewissel: kopie in `/var/backups/cf-lokale-ai/<tijd>-voor-<v>`
  (online sqlite-backup met integriteitscontrole, `/etc/lokale-ai.env`,
  `/var/lib/lokale-ai-services`); install.sh maakt er zelf ook een.
* Mislukt install.sh (gezondheid `/healthz`), dan zet install.sh de vorige
  release terug; was de nieuwe al gestart ("Rolling back"), dan zet het
  script ook de database van vóór de update terug (de omgezette blijft
  ernaast staan) en wordt de vorige versie vastgezet
  (`/var/lib/cf-lokale-ai/vastgezet`) tot de Versie in ClusterForge
  verandert. Een oudere versie dan wat draait weigert het: dat is
  Terugdraaien (draaiboek, `install.sh --terug`, met database).
* Zelfde versie, andere instellingen: alleen `lokale-ai.env` aanpassen en
  `lokale-ai` herstarten (geen herinstallatie).

## Geheimen

* Namen `LAI_*` (zoals `LAI_OIDC_CLIENT_SECRET`), niet `LAI_PORT`,
  `LAI_HOST`, `LAI_DATA_DIR`, `LAI_MANAGED_BY`, `LAI_ADMIN_*`. Waarden
  zonder regeleinde, aanhalingstekens of backslash (systemd leest
  `lokale-ai.env` letterlijk).
* Versleuteld (AES-GCM, AAD `lokale-ai:<cluster>:<naam>`), alleen laatste 4.
* Naar de host als `/etc/cf-lokale-ai/secrets.env` (0600, filestap die nooit
  inhoud logt); `lokale-ai-ctl.sh geheimen` zet ze in `/etc/lokale-ai.env`
  met Python (in place: root:lokaleai 0640 blijft), **nooit op een
  opdrachtregel**. Weggehaald in ClusterForge = leeg in `lokale-ai.env`.
  Alleen `lokale-ai` herstart, en alleen bij een wijziging. Lus
  `lokaleaisecrets` elke 10 min.
* Uitvoer van install.sh gaat door een masker (wachtwoord/geheim/token).
  `/root/lokale-ai-admin.txt` leest of toont het script nooit; de status
  zegt alleen dat het bestand er staat.

## Wat de rol nooit doet

Docker of Ollama herstarten/stoppen, modellen laden/ontladen/wissen,
`latest`. Ollama wordt alleen gelezen (`/api/version` in de status). Geen
dienst `ollama` of `docker` in de template (dan zou ClusterForge ze kunnen
herstarten). Tests controleren dat.

## Overname (CT 151, 0.2.1)

Stap `overnemen` (eenmalig): kopie van database, `lokale-ai.env` en
catalogusdiensten, niets wissen. Daarna werkt `apply` bij naar de Versie
(0.2.1 → 0.2.3) met install.sh, dat `lokale-ai.env`, de data en de releases
houdt. Zie `/mnt/project-files/clusterforge/lokale-ai/overnameplan-ct151.md`.
