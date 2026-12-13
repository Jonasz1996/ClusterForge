# ModLab op één host (plugin modlab, 13/12)

Opdracht Jonas 13/12: ModLab (repo `Jonasz1996/game-modding`, nu met de hand
op CT 130 in Docker) als app in ClusterForge, uitgerold op één standalone host
(geen cluster, geen VIP), met .env-beheer, updates per commit-tag uit GHCR, een
kopie vóór elke update en een terugvalpunt. Later komt Lokale AI (Ollama en de
AI-worker, nu op CT 151) op dezelfde host.

## Onderdelen

| Wat | Waar |
| --- | --- |
| Plugin `modlab` (standaard **uit**) | `internal/plugins` — `Templates: [modlab]`: uit = template niet in de lijst en uitrollen weigert (404 `plugin_off`); bestaande clusters blijven werken. |
| Template `modlab` 1.0.0 | `internal/templates/builtin/modlab/1.0.0` — één rol `modlab` met `count: 1`, Docker, compose-project `cf-modlab`, dienst `cf-modlab`, script `modlab-ctl.sh`. |
| Geheimen | `internal/modlab`, migratie `00253_modlab` (`modlab_secrets`, `modlab_hosts`), API `/api/v1/modlab`, pagina Apps → ModLab (`/apps/modlab`). |

## Versies en updates

* Parameter `modlab_ref` (Versie) = tag van `ghcr.io/jonasz1996/modlab`, bij
  voorkeur de korte commit (7 tekens). `rebuild: true`, en als versieparameter
  (`*_ref`) zet de plugin veiligheidskopie bij Bijwerken Snapshot vooraf aan.
* `bouwen` aan: de host bouwt de commit zelf uit Git (`docker build`), voor
  zolang er geen image in GHCR staat.
* `modlab-ctl.sh restart-if-changed`: bij een andere versie eerst een kopie
  (`/var/backups/cf-modlab/<tijd>-voor-<tag>`: `modlab.db` via `sqlite3 .backup`
  met integriteitscontrole, plus alle bestanden < 2 MB van de datamap in
  `klein.tar.gz`), dan het nieuwe image, herstart en `GET /api/health`
  (120 s). Niet gezond: de kopie en het vorige image gaan vanzelf terug, de
  versie wordt vastgezet (`/var/lib/cf-modlab/vastgezet`) tot de Versie in
  ClusterForge verandert, en de stap faalt zodat Toepassen het toont.
* Grote gegevens (uploads, banks, opnames) zitten niet in die kopie: daar is
  de Proxmox-snapshot (Snapshot vooraf) of PBS het terugvalpunt.
* Draaiboek: Stand, Logboek, Kopie nu maken, Kopieën tonen, Terugzetten.

## Geheimen (.env)

* Per cluster `NAAM=waarde`, naam zoals in een .env (`^[A-Z][A-Z0-9_]{0,63}$`,
  niet `MODLAB_DATA`/`MODLAB_IMAGE`/`MODLAB_DATA_DIR`), waarde 1–4096 tekens
  zonder regeleinde.
* Versleuteld met de masterkey (AES-GCM, AAD `modlab:<cluster>:<naam>`).
  Terug komen alleen naam, laatste 4 tekens (bij ≥ 8 tekens), tijd en wie.
  Events `modlab.secret_set`/`modlab.secret_deleted` met alleen de naam.
* Op de host als `/etc/cf-modlab/secrets.env` (root, 0600) met een filestap
  van de agent (die logt nooit inhoud), daarna `restart-if-changed`. De lus
  `modlabsecrets` zet ze elke 10 min opnieuw neer (nieuwe of herstelde host).
* Volgorde in compose (`env_file`): `overgenomen.env` < `modlab.env`
  (parameters) < `secrets.env`.
* SMB naar de game-pc: ModLab leest dat nu uit `data/source.json`. Met de patch
  voor game-modding (`MODLAB_SMB_SERVER/SHARE/USER/PASSWORD/PORT/GAME_PATH`)
  komt het uit de omgeving, en het wachtwoord uit de omgeving komt nooit in
  `source.json`.

## Overname van een bestaande installatie

Parameters `overnemen_van` (map met `docker-compose.yaml`, zoals
`/srv/modlab`) en `data_dir` (haar `data/`). Stap `overnemen`: kopie, oude
`.env` → `/etc/cf-modlab/overgenomen.env` (0600, terugval), oude containers
stoppen en verwijderen (nooit `down -v`; de data is een bind mount). Bestaat
de datamap niet maar `overnemen_van/data` wel, dan stopt de stap met uitleg:
ModLab start nooit met een lege datamap.

## Lokale AI op dezelfde host (modlab 1.1.0)

Gebouwd als parameter `lokale_ai` van modlab 1.1.0, met hetzelfde script en
dezelfde paden als de template `lokale-ai` (plugin lokale-ai): zie
`lokale-ai.md`. Het eerdere plan (compose-project `cf-modlab-ai` met Ollama
in Docker) is vervallen: Lokale AI installeert zichzelf met install.sh en
Ollama staat al op de host. ClusterForge beheert Ollama nooit. Zet
`ollama_url` van ModLab dan op het IP van de host (niet 127.0.0.1: ModLab
draait in Docker).
