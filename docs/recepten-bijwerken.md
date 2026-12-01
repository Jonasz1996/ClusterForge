# Recepten bijwerken en terugdraaien

Jonas wil alle updates via ClusterForge doen (1/12). Deze pagina zegt wat er gebeurt als je de versie van een app in een recept verandert, welke back-ups ClusterForge vooraf maakt en hoe je terug gaat.

## Bijwerken

1. Open het cluster → kaart **Specificatie** → **Wijzigen…**.
2. Zet de **Versie** (een commit, tag of branch, of een image-tag bij Authentik) op de nieuwe waarde.
3. Het plan toont wat er per node verandert. Het vinkje **Eerst een snapshot van elke node die verandert** staat standaard aan (zie [Snapshot vooraf](#snapshot-vooraf)).
4. Kies **Toepassen**.

ClusterForge werkt dan **één node tegelijk** bij:

- eerst de nodes zonder VIP, de VIP-node als laatste;
- per node: snapshot, back-up van de app, bouwen of het image halen, herstarten en de controle dat de node gezond is en de nieuwe versie draait;
- na elke node wacht het op verse heartbeats, op de VIP's en op de controles van het recept;
- mislukt een node, dan stopt de uitrol daar en blijven de andere nodes op de oude versie.

Een versie verandert dus nooit meer alleen de regel `VERSION` in het script: de parameter **Versie** bouwt het hele recept per node opnieuw. Alleen het mediaplatform werkt anders, zie de tabel.

## Na de herstart: de controle en de status

Na het bouwen herstart ClusterForge de app op de node en wacht tot ze gezond is én de nieuwe versie draait, voor de volgende node begint. In de stap van de taak staat dan:

| Recept | Gelukt | Mislukt (de uitrol stopt op deze node) |
| --- | --- | --- |
| cssthema, VaultX | `cssthema draait commit <commit> en is gezond` (VaultX idem) | `… antwoordt niet gezond … na de herstart (commit …)`, met de laatste logregels van de dienst |
| Homepage | `draait commit <commit> en is gezond` (de api toont de commit uit `/etc/cf-homepage/versie`) | `de homepage draait niet gezond op commit … na 2 minuten`, met de laatste logregels |
| Authentik | `Authentik <versie> draait en is gezond` | `Authentik <versie> antwoordt niet gezond op /-/health/ready/ na de herstart`, met de laatste logregels van de server |

Bij een mislukte taak staat bovenaan ook wat je doet: de logregels lezen, het draaiboek **Terugdraaien na een update** volgen, of de vorige versie terugzetten. Toepassen opnieuw openen toont de vorige mislukte Toepassen met de stap en de node.

Het commando **Stand van deze node** (status) toont per node:

| Regel | Betekent | Als er LET OP staat |
| --- | --- | --- |
| `versie:` | de versie in het recept en de commit die gebouwd is | |
| `code:` (cssthema, VaultX) | alleen als de uitgecheckte code een andere commit is dan gebouwd | iemand of iets veranderde de code na de build: **Toepassen** opnieuw bouwt de juiste commit |
| `versiebestand:` (homepage) | alleen als het versiebestand een andere commit noemt dan gebouwd | idem: **Toepassen** |
| `draait:` (cssthema, VaultX, homepage) | de dienst draait de gebouwde commit en sinds wanneer | `gebouwd na de laatste start`: de dienst draait nog de vorige build; een herstart (of Toepassen) lost het op |
| `draait:` (Authentik) | het image dat draait, `(zoals het recept)` | `NIET <image>`: de herstart na Toepassen gebeurde nog niet of mislukte; zie de logregels en Toepassen opnieuw |
| `LET OP: de database is teruggezet` (Authentik) | na **Back-up van vóór de update terugzetten** | Authentik start pas als **Versie** weer op de teruggezette versie staat (Wijzigen, Toepassen) |

## Wat elk recept vooraf bewaart

| Recept | Bij een nieuwe versie | Waar | Terugzetten |
| --- | --- | --- | --- |
| cssthema | dump van de database, de eigen bestanden en de commit; zonder back-up wordt er niet gebouwd | `/var/backups/cf-cssthema/cssthema-…-voor-update` | commando **Back-up van vóór de update terugzetten** (VIP-node) |
| VaultX | dump van de database, `.env` en de commit; zonder back-up wordt er niet gebouwd | `/var/backups/cf-vaultx/vaultx-…-voor-update.dump` | commando **Back-up van vóór de update terugzetten** (VIP-node) |
| Homepage | dump van de database, met de commit en de versie van TimescaleDB; zonder back-up wordt er niet gebouwd | `/var/backups/homepage/cf-voor-update/homepage-….dump` (de laatste 10) | commando **Back-up van vóór de update terugzetten**, op de node met de primary van de database |
| Authentik | dump van de database voor het nieuwe image gehaald wordt (de migraties gaan maar één kant op); zonder dump blijft het oude image | `/var/lib/cf-authentik/voor-update/authentik-….dump` (de laatste 10) | **Authentik stoppen (alle nodes)**, dan **Back-up van vóór de update terugzetten**, zie hieronder |
| Mediaplatform | niets vanzelf: de versie (`platform_ref`) verandert niets op de nodes | eigen back-up van het platform | commando **Platform bijwerken** / het draaiboek van het platform |
| Zabbix, generiek (image) | geen app-back-up; wel de snapshot vooraf | Proxmox | **Updates → Snapshots** |

Met het commando **Back-ups van vóór een update** (of **Back-ups op deze node**) zie je per node welke back-ups er zijn, met de commit of de versie. **Nu een back-up maken** maakt er meteen een.

## Snapshot vooraf

Voor Toepassen een bestaande node wijzigt, neemt ClusterForge een snapshot van zijn gast in Proxmox (naam `cfupd…`). Die staat bij **Updates → Snapshots**:

- kies er een cluster om alleen dat cluster te zien;
- **Terugzetten…** zet die ene gast terug en start hem (na bevestiging);
- **Alles van deze taak verwijderen…** ruimt de snapshots van één Toepassen samen op.

ClusterForge verwijdert een snapshot nooit vanzelf. Een oude snapshot neemt steeds meer ruimte in, dus ruim ze op als de update goed is.

Lukt de snapshot niet, bijvoorbeeld door een bind mount of een opslag zonder snapshots, dan staat **GEEN snapshot** in de stap en gaat Toepassen door. Dat komt ook in het logboek en in Prometheus (`clusterforge_apply_snapshot_failed_24h`, alarm `ClusterForgeSnapshotVoorToepassenMislukt`). Kan een cluster nooit snapshots nemen, zet het vinkje dan uit in het venster Toepassen. Dat geldt daarna voor dat cluster.

Een snapshot zet één node terug. Een gedeelde database (Patroni, Galera) gaat er niet mee terug: daarvoor dient de back-up van de app.

## Terugdraaien

### cssthema, VaultX en homepage

1. Zet **Versie** terug op de commit van de back-up (`backups` toont hem) en kies **Toepassen**. ClusterForge bouwt elke node weer op die commit.
2. Voer het commando **Back-up van vóór de update terugzetten** uit: op de VIP-node (cssthema, VaultX) of op de node met de primary van de database (homepage).
   - Het commando weigert als de gebouwde commit niet die van de back-up is.
   - Het bewaart eerst de stand van nu (`…-voor-terugzetten`) en zet daarna de database en de bestanden terug.
3. Herstart de app op de andere nodes. Bij de homepage gaat dat met het commando **Homepage herstarten (na terugzetten)**.

### Authentik

Alle nodes draaien tegelijk tegen één database, dus eerst stoppen ze allemaal. Met de commando's van het draaiboek:

1. **Authentik stoppen (alle nodes, vóór terugzetten)**.
2. **Back-up van vóór de update terugzetten**: de nieuwste dump van vóór een update. Het weigert zolang Authentik ergens nog draait of met de database verbonden is. De stand van nu gaat eerst in een dump `…-voor-terugzetten`; het terugzetten zelf gebeurt in één transactie, dus bij een fout verandert er niets.
3. Zet **Versie** terug op de versie die het commando noemt en kies **Toepassen**. Zolang het recept op een nieuwere versie staat, start Authentik niet op de teruggezette database (anders migreert hij meteen weer).
4. **Authentik starten (alle nodes, na terugzetten)**.

Kies je later weer een nieuwere versie, dan maakt de update eerst een nieuwe dump en vervalt de vergrendeling.

### Een snapshot

Gaat de app niet meer en kan het niet anders: **Updates → Snapshots → Terugzetten…** op die node. Alles wat er sindsdien op die node veranderde, is dan weg.

## Zie ook

- Instellingen → API: de metrieken `clusterforge_update_snapshots` en `clusterforge_apply_snapshot_failed_24h`, met hun alarmen ([Prometheus koppelen](prometheus.md)).
- [Power BI en Excel](powerbi.md): de tabel `update_snapshots`.
