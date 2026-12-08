# Config-back-up (plugin configbackup, 8/12)

Vraag Jonas 8/12: "OPNsense-plugin uitbreiden naar config-back-up; back-up nemen van andere bestaande apps zoals Proxmox /etc/pve en /etc/network/interfaces". Komt in ClusterForge (niet in media of Vault-X).

## Wat

- **Nodes via de agent** (protocol 64, subject `cfgbackup`): de agent leest bestanden en mappen als tar.gz (op een Proxmox-host ook `/etc/pve`, PBS `/etc/proxmox-backup`) en zet gekozen bestanden terug.
  - Alleen onder `/etc`, `/usr/local/etc`, `/root/.ssh`, `/var/spool/cron/crontabs`; nooit `/etc/shadow`, `/etc/gshadow`, `/etc/clusterforge` (sleutels van de agent).
  - Overgeslagen: virtuele bestanden van pmxcfs (`/etc/pve/.members`, ...), `lrm_status`, `manager_status`, `/etc/pve/priv/lock`; bestanden > 1 MiB; archief > 680 KiB gecomprimeerd (NATS-grens).
  - Terugzetten: de agent bewaart eerst wat er stond onder `/var/lib/clusterforge/configbackup/<tijd>/`; in `/etc/pve` schrijft hij rechtstreeks (pmxcfs), elders atomisch met rechten en eigenaar.
- **OPNsense zonder agent via de API** (werking van de plugin opnsense in media, PR 342): Basic auth met sleutel+geheim, `GET /api/core/backup/download/this` (bij 404 `/api/backup/backup/download`), test met `providers`, geschiedenis `backups/this`, `revert_backup/<id>`, `system/reboot`. Volledig terugzetten via de webinterface (`/` login met CSRF, `diag_backup.php` multipart). Versleutelde export in het OPNsense-formaat (AES-256-CBC, PBKDF2-SHA512 100000) maken en inlezen. Geen DOCTYPE/ENTITY, wortel `<opnsense>`, max 50 MB.
- **OPNsense met agent** houdt zijn eigen back-ups (fase 34, `opnsense_backups`); de pagina verwijst ernaar.

## Opslag (migratie 00241)

- `configbackup_versions`: inhoud versleuteld met de masterkey (AAD `configbackup:<id>`), leesbaar manifest (pad, grootte, rechten, eigenaar, HMAC-SHA256 met een afgeleide sleutel, geheim ja/nee).
- Geen dubbele versies: vingerafdruk over het manifest (node) of de HMAC van config.xml; gelijk = `seen_at` verzetten.
- Bewaren: de nieuwste `keep` (standaard 60) niet-vastgezette versies; vastgezette blijven. Terugzetten zet de stand van vlak ervoor vast.
- `configbackup_opnsense`: adres, `verify_tls` (standaard uit), sleutel+geheim versleuteld.

## Gepland

Lus `configbackup` (elke 5 min, advisory lock): elke node/firewall waarvan de laatste poging ouder is dan `every_hours` (24; 0 = alleen met de hand); na een fout pas na een uur opnieuw. Eerste fout van een reeks: event `configbackup.failed` (melding bij Mislukte acties).

## Veiligheid

Downloaden en terugzetten altijd met code of wachtwoord. Diff en bekijken maskeren wachtwoorden; sleutels en wachtwoordbestanden (`/etc/pve/priv`, `*.key`, `PRIVATE KEY`) nooit getoond. Geen inhoud of geheim in logs of events.

## Later

- Versleutelde kopie naar Vault-X (optioneel).
- OPNsense-plugin uit media naar CF verhuizen (bestaande versies: downloaden in media, inlezen hier).
