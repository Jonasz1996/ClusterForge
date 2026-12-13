# AI-diagnose (plugin ai-diagnose, Jonas 13/12)

Bouwt op de plugin `ai` (zie ai-ollama.md). Standaard uit.

## Wat
- Knop AI → Diagnose: de AI leest de hele toestand met dezelfde leestools als de scan (rechten van een viewer, zonder geheimen) en geeft bevindingen in vijf niveaus: kritiek, hoog, middel, laag, info.
- Per bevinding: oorzaak, impact, fix, en `command` (exact commando of diff, alleen om te lezen; `# op <hostname>`).
- Een fix met knop is een voorstel (ai_actions, source `diagnose`) met Ja/Nee. Na Ja: ExecuteAiAction, zelfde pad als de andere voorstellen (jouw rechten, wachtwoord/TOTP bij hoog risico, slug bij productie).

## Vangrails (gelden voor elke AI-actie, ook assistent, scan en AI-API)
- Kill-switch: `ai_settings.kill_switch` (knop, aan zonder wachtwoord, uit met wachtwoord/code) of `CF_AI_KILL_SWITCH=1` (vast). Aan = geen vragen, scans, diagnoses, voorstellen of uitvoeringen; lopende AI-taken worden geannuleerd. ClusterForge zelf draait door.
- Buitensluiten: acties `firewall_toepassen` en `crowdsec_toepassen` en shellcommando's die firewall, SSH, gebruikers, netwerk, de agent, uitzetten of schijven raken (`LockoutCommand`) worden nooit voorgesteld of uitgevoerd.
- Eén clusterlid tegelijk: een verstorende actie op een heel cluster mag alleen als de knop zelf rolt (taak opnieuw, database herstellen, updates). Niet als een ander lid down/unknown/split_brain of in onderhoud is (behalve een herstelactie), en niet als er op een ander lid of het cluster al een taak of AI-actie loopt.
- Snapshot vooraf (Proxmox-gast, `cfupd…`, na 7 dagen opgeruimd) voor verstorende acties op één node; kan dat niet, dan 409 `no_backup`/`backup_failed` en moet de beheerder expliciet "zonder snapshot" aanvinken. Updates nemen zelf hun snapshot.
- Elke weigering: ai_audit kind `guard` + event `ai.action_blocked`.

## Model
- Standaard lokale Ollama (GPU-vensters, zoals de scan).
- Optioneel Anthropic (`provider = anthropic`, standaard `claude-opus-5-5`, server-side fallbacks). Sleutel versleuteld met secrets.Box (AAD `ai_settings:cloud_key`), nooit in log/audit/events, alleen de laatste 4 tekens terug. Wijzigen vraagt wachtwoord/code.
- AI onbereikbaar: de taak wacht of faalt met een nette fout; de kern importeert aiops niet.

Migratie 00251.

## AI-CVE-check (13/12, migratie 00252)
- Elke nacht (instelling `cve_nightly`, uur `cve_hour` UTC, standaard 2) en met "Nu controleren": de AI weegt de open bevindingen van Kwetsbaarheden die nog geen (actueel) advies hebben: `cve` (apt, Debian Security Tracker + KEV), `tools` image:/app: (Trivy: images en pip/npm in /opt, /srv, /var/www), `pentest`, `netwerk`. Per bevinding: uitbuitbaar (ja/nee/onbekend), prioriteit (5 niveaus, KEV minstens hoog), fix_soort (apt/image/config/niets), fix en commando. Tabel `ai_cve_notes`, digest = vingerafdruk van de bevinding (verandert ze, dan opnieuw wegen). Max 240 per ronde in stukken van 12; gaat het GPU-venster dicht, dan volgt een nieuwe ronde.
- Nieuwe kritieke: event `security.cve_critical` (altijd een melding; centrale meldingen sturen alle `security.*` naar het kanaal `beveiliging`, eigen keuze via Topics["beveiliging"]).
- Kwetsbaarheden → AI-advies: KEV en kritiek bovenaan. Oplossen = `ProposeCVEFix`: voorstel `updates_installeren` met `apt.only` (de binaire pakketten van alle leden samen) of Docker, `cluster_id` als dezelfde bevinding op meer leden open staat (rolling, VIP-houder laatst), `snapshot: true`, `failover: true`. Uitvoeren na Ja via /ai/actions/{id}/execute met alle vangrails. Proxmox-hosts, PBS, OPNsense, TrueNAS: geen knop (`host_only`), en de vangrail weigert elke verstorende AI-actie daar.
- Automatisch zonder klik: alleen wat de bestaande plugin beveiligingsupdates al doet (per cluster met automatisch bijwerken aan, alleen CVE-pakketten); de AI zelf past nooit iets toe.

## Pentest als bron
`POST /api/v1/pentest/findings` met een API-token (cfa_) met scope `pentest` (Jonas maakt het zelf aan; het token komt nooit in een log):

```json
{"source": "pentest-ronde-2", "full": true,
 "findings": [{"host": "192.168.10.41", "port": 22, "proto": "tcp", "title": "Zwakke SSH-MAC's",
   "severity": "medium", "cve": "", "description": "hmac-sha1, umac-64", "fix": "", "evidence": "", "id": "ssh-mac", "kev": false}]}
```
host = IP of hostnaam (ook FQDN) van een node; anders staat de bevinding bij het adres (`unmatched`). severity: critical/high/medium/low/info (of NL). `full: true` = de hele ronde voor de hosts erin (wat ontbreekt, is opgelost). Antwoord: `{accepted, nodes, unmatched, skipped}`.
