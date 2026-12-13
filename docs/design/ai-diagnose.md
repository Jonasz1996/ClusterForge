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
