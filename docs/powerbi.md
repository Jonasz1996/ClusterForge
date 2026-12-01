# Data in Power BI of Excel

`/metrics` geeft de stand van ClusterForge nu, voor Prometheus ([Prometheus koppelen](prometheus.md)). Voor inzicht over langere tijd, zoals uptime per maand, welke taken het vaakst mislukken of welk verkeer de firewall blokkeert, geeft `/api/v1/data` de geschiedenis als tabellen. Power BI, Excel (Power Query), Grafana ([ClusterForge in Grafana](grafana.md)) of een eigen script lezen ze rechtstreeks.

## Token

Hetzelfde token als voor Prometheus: **Instellingen → API-tokens → Token maken**, bij **Waarvoor** kies je **Metrics en data (Prometheus, Power BI)**. Het geldt voor alle clusters en kan alleen lezen.

## De tabellen

`GET /api/v1/data` geeft de lijst met kolommen. Een tabel haal je met `GET /api/v1/data/<tabel>`:

| Tabel | Eén rij per | Tijd |
| --- | --- | --- |
| `clusters` | cluster, met de toestand nu | nu |
| `nodes` | node, met cluster, adres en agent | nu |
| `vips` | VIP met cluster, interface, eigenaar nu, `owner_since` en `changes_24h` (wissels van eigenaar in 24 uur) | nu |
| `updates` | node met openstaande updates (`pending`), waarvan `security`, `reboot_required` en wanneer apt laatst ververste | nu |
| `findings` | open of aanvaarde beveiligingsbevinding: ernst, titel, node, `days_open`, `accepted_until` (opgeloste niet) | nu |
| `update_snapshots` | snapshot die ClusterForge nam vóór een update of Toepassen: node, gast, taak (`job_kind`), genomen, teruggezet, verwijderd en `age_days` | nu |
| `users` | account: rol, `totp_enabled`, `authentik_linked`, `disabled`, aangemaakt, `last_login_at` en `last_login_method`, `logins_30d`, `break_glass`, `temp_password_until` (ongebruikt tijdelijk wachtwoord); geen wachtwoorden, geheimen of adressen | nu |
| `attention_daily` | Wat moet ik doen per dag en kleur (`red`, `amber`): `max_count` (hoogste tegelijk) en `last_count`; vanaf deze versie | periode |
| `agents` | agent per node: versie, online, laatst gezien en toestand tegenover de aangeboden agent (`outdated`, `failed` …) | nu |
| `certificates` | certificaat op een node, in NPM of in Proxmox: waar, uitgever, `not_after`, `days_left` en status | nu |
| `uptime_daily` | cluster per dag: uptime %, seconden plat en verminderd, aantal keren plat | periode |
| `incidents` | incident dat in de periode begon, met duur, wat geraakt was en de notitie over de oorzaak (`note`, `note_by`) | periode |
| `jobs_daily` | dag, soort taak en uitkomst, met aantal en gemiddelde duur | periode |
| `jobs` | taak die in de periode begon: soort, titel, uitkomst, cluster, node, pogingen, duur en fout (300 tekens) | periode |
| `rollouts` | Toepassen (`cluster.apply`) die in de periode begon: cluster, template, `version`, `revision`, `mode`, wie, uitkomst, `nodes`, `snapshots`, duur, fout en bij een mislukte `failed_step` en `failed_node` (waar de uitrol stopte) | periode |
| `events_daily` | dag en soort regel in het logboek, met aantal | periode |
| `logins_daily` | dag, gebruiker en uitkomst van de logins (`ok`, `failed`), met manier of reden; geen adressen | periode |
| `account_events` | elke wijziging en login van een account: tijd, account, soort (`action`), door wie (`by`: gebruiker, `system` of `agent`) en manier van aanmelden; geen adressen | periode |
| `db_stuck` | elke keer dat een MariaDB-node vastzat: begin, node, cluster, reden, einde, duur, `killed`, `restarted`, `alarm` en wat hielp (`did`); zonder einde zit hij nog vast | periode |
| `notify_daily` | dag, soort, niveau en uitkomst van de meldingen (los, gebundeld, herhaling, gedempt, grens, stille uren), met aantal | periode |
| `notify_channels` | dag en meldingskanaal: afleveringen gelukt, mislukt en tests | periode (30 dagen bewaard) |
| `muted` | wat nu gedempt is (soort, titel of cluster), sinds, tot wanneer en hoeveel er de laatste 24 uur tegengehouden werd | nu |
| `notify_titles` | dag, soort en titel van de meldingen, met aantal, los, gebundeld en tegengehouden | periode |
| `attention` | regel van Wat moet ik doen nu, met kleur (`tone`), aantal en sinds wanneer hij er staat | nu |
| `capacity` | schijf, datastore of host: bezetting nu, groei per week en dagen tot vol (leeg zonder groei) | nu |
| `capacity_daily` | schijf, datastore of host per dag: gebruikt en totaal in bytes | periode |
| `backups` | bewaakte VM, met de nieuwste back-up en of die vers is | nu |
| `backups_daily` | dag, Proxmox, opslag en VM: aantal back-ups, grootte en mislukte PBS-verificaties (wat Proxmox nog bewaart) | periode |
| `tests` | back-upcontrole, failovertest, rampoefening of herstelrepetitie | periode |
| `zabbix_problems` | Zabbix-probleem op een ClusterForge-node, met duur en `tags` (`tag:waarde, tag`, vanaf deze versie) | periode |
| `flows_hourly` | stroom door een OPNsense-firewall per uur: van, naar, poort, actie, aantal, met namen | periode (30 dagen bewaard) |

Opties:

- `from` en `to`: een datum (`2026-11-01`, middernacht lokale tijd) of een RFC 3339-tijd. Standaard de laatste 30 dagen; hoogstens 400 dagen per aanvraag.
- `columns=day,cluster,uptime_percent`: alleen deze kolommen, in deze volgorde. Een onbekende kolom geeft `400` met de lijst die wel bestaat.
- `format=csv`: CSV met komma's en een punt als decimaalteken, met een kopregel. Zonder `format` krijg je JSON: een lijst rijen.

Tijden staan in UTC. Een antwoord heeft hoogstens 50.000 rijen; staat er meer, dan zegt de kop `X-ClusterForge-Truncated` het en vraag je een kortere periode.

Of Power BI nog ververst, zie je in Prometheus: `clusterforge_data_last_read_timestamp_seconds{table}` is per tabel de laatste lezing, en het alarm **ClusterForgeDataNietGelezen** gaat af na twee dagen zonder lezing. Kreeg een rapport een afgekapt antwoord, dan telt `clusterforge_data_truncated_total{table}` op en gaat **ClusterForgeDataAfgekapt** af. Hoe lang een tabel nodig heeft, staat in `clusterforge_data_last_read_seconds{table}`; boven 30 seconden gaat **ClusterForgeDataTraag** af.

## Power BI Desktop

1. **Gegevens ophalen → Lege query**, dan **Geavanceerde editor**.
2. Plak dit, met je eigen adres en token:

   ```
   let
       Bron = Json.Document(Web.Contents("http://192.168.113.153:8080/api/v1/data/uptime_daily",
           [Query = [from = "2026-01-01"], Headers = [Authorization = "Bearer cfa_..."]])),
       Tabel = Table.FromRecords(Bron)
   in
       Tabel
   ```

3. Zet de types van de kolommen goed (datum, getal) en herhaal voor elke tabel die je wilt.

Bij de vraag naar aanmelden kies je **Anoniem**: het token zit al in de kop. Wil je het token niet in elke query, zet het dan in een parameter.

Handige eerste rapporten:

- Uptime per cluster per maand: `uptime_daily`, gemiddelde van `uptime_percent` per maand van `day`.
- Waar het verkeer naartoe gaat: `flows_hourly`, som van `count` per `src_name` en `dst_name` (een Sankey-visual werkt goed), gefilterd op `action`.
- Wat het vaakst misloopt: `jobs_daily` met `status = failed`, per `kind`.
- De traagste taken: `jobs`, gesorteerd op `duration_seconds`.
- Wie het meeste lawaai maakt: `notify_titles`, som van `count` per `title`, aflopend.

## Voorbeeld: een maandrapport

Een rapport van één pagina dat elke maand hetzelfde toont: hoe beschikbaar alles was, wat er misging en hoeveel ruis de meldingen hadden.

1. Laad `uptime_daily`, `incidents`, `jobs_daily`, `jobs`, `notify_daily`, `notify_titles` en `logins_daily` zoals hierboven, met `from` op de eerste van vorige maand. Zet `day` en `started_at` op het type datum.
2. Maak een datumtabel (**Modelleren → Nieuwe tabel**):

   ```
   Datum = CALENDAR(DATE(2026, 1, 1), TODAY())
   ```

   en koppel `Datum[Date]` aan `uptime_daily[day]`, `jobs_daily[day]`, `notify_daily[day]`, `notify_titles[day]`, `logins_daily[day]`, `jobs[created_at]` en `incidents[started_at]` (de tijden als datum).
3. Maatregelen (**Nieuwe meting**):

   ```
   Uptime % = AVERAGE(uptime_daily[uptime_percent])
   Keren plat = SUM(uptime_daily[outages])
   Mislukte taken = CALCULATE(SUM(jobs_daily[count]), jobs_daily[status] = "failed")
   Meldingen los = CALCULATE(SUM(notify_daily[count]), notify_daily[outcome] = "sent")
   Meldingen tegengehouden = CALCULATE(SUM(notify_daily[count]), notify_daily[outcome] IN {"repeat", "muted", "limited", "quiet"})
   Mislukte logins = CALCULATE(SUM(logins_daily[count]), logins_daily[outcome] = "failed")
   Langste taak (min) = DIVIDE(MAX(jobs[duration_seconds]), 60)
   ```

4. De pagina:
   - een **slicer** op `Datum[Date]` met **Relatief datumfilter: vorige 1 maand**;
   - zes **kaarten**: Uptime %, Keren plat, Mislukte taken, Meldingen tegengehouden, Mislukte logins en Langste taak (min);
   - een **tabel** met `uptime_daily[cluster]` en Uptime %, oplopend gesorteerd, zodat het slechtste cluster bovenaan staat;
   - een **gestapeld kolomdiagram** van `notify_daily[count]` per week, met `outcome` als legenda: zo zie je of het bundelen en dempen de ruis echt kleiner maakt;
   - een **tabel** van `notify_titles` met `title` en de som van `count`, aflopend en beperkt tot de top 10 (**Filters → Top N**): wie maakt het meeste lawaai;
   - een **tabel** van `jobs` met `status = failed`, met `title`, `kind`, `cluster`, `created_at` en `error`: wat er precies misliep;
   - de lijst `incidents` met `title`, `clusters`, `duration_minutes` en `note` (de oorzaak, zoals die bij het incident genoteerd werd).
5. Publiceer naar de Power BI-service en plan een vernieuwing (dagelijks is genoeg). De service bereikt `192.168.113.153` alleen via een **on-premises data gateway** in je netwerk.

Kloppen de kolomnamen niet met deze voorbeelden, kijk dan bij `GET /api/v1/data`: daar staat per tabel de exacte lijst.

## Excel

**Gegevens → Gegevens ophalen → Uit andere bronnen → Lege query** en dezelfde query als hierboven. Of in één keer als CSV:

```sh
curl -H "Authorization: Bearer cfa_..." "http://192.168.113.153:8080/api/v1/data/incidents?from=2026-01-01&format=csv" -o incidents.csv
```
