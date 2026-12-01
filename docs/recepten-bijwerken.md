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

## Wat elk recept vooraf bewaart

| Recept | Bij een nieuwe versie | Waar | Terugzetten |
| --- | --- | --- | --- |
| cssthema | dump van de database, de eigen bestanden en de commit; zonder back-up wordt er niet gebouwd | `/var/backups/cf-cssthema/cssthema-…-voor-update` | commando **Back-up van vóór de update terugzetten** (VIP-node) |
| VaultX | dump van de database, `.env` en de commit; zonder back-up wordt er niet gebouwd | `/var/backups/cf-vaultx/vaultx-…-voor-update.dump` | commando **Back-up van vóór de update terugzetten** (VIP-node) |
| Homepage | dump van de database, met de commit en de versie van TimescaleDB; zonder back-up wordt er niet gebouwd | `/var/backups/homepage/cf-voor-update/homepage-….dump` (de laatste 10) | commando **Back-up van vóór de update terugzetten**, op de node met de primary van de database |
| Authentik | dump van de database voor het nieuwe image gehaald wordt (de migraties gaan maar één kant op); zonder dump blijft het oude image | `/var/lib/cf-authentik/voor-update/authentik-….dump` (de laatste 10) | met de hand, zie hieronder |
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

Authentik heeft geen commando om terug te zetten, want alle nodes draaien tegelijk tegen één database. Met de hand:

1. Stop `cf-authentik` op alle nodes.
2. Zet **Versie** terug op het vorige image en kies **Toepassen**.
3. Zet de dump terug met `pg_restore --clean --if-exists --no-owner -d <database> /var/lib/cf-authentik/voor-update/authentik-….dump` (de gegevens staan in `/etc/cf-authentik/authentik.env`).
4. Start `cf-authentik` weer, eerst op de VIP-node.

### Een snapshot

Gaat de app niet meer en kan het niet anders: **Updates → Snapshots → Terugzetten…** op die node. Alles wat er sindsdien op die node veranderde, is dan weg.

## Zie ook

- Instellingen → API: de metrieken `clusterforge_update_snapshots` en `clusterforge_apply_snapshot_failed_24h`, met hun alarmen ([Prometheus koppelen](prometheus.md)).
- [Power BI en Excel](powerbi.md): de tabel `update_snapshots`.
