# ClusterForge in Grafana

Er zijn twee manieren om ClusterForge in Grafana te zien. Ze vullen elkaar aan:

| Wat | Hoe | Voor |
| --- | --- | --- |
| De stand nu, als tijdreeks | Prometheus of VictoriaMetrics leest `/api/v1/metrics` ([Prometheus koppelen](prometheus.md)) | grafieken over tijd, alarmen |
| De geschiedenis als tabellen | Grafana leest `/api/v1/data` rechtstreeks met de **Infinity**-plugin | uptime per dag, incidenten, taken, meldingen, capaciteit, flows |

De tweede manier heeft geen extra database nodig: Grafana vraagt de tabellen op wanneer een paneel ze toont.

## 1. Token

Gebruik hetzelfde token als voor Prometheus: **Instellingen → API-tokens**, met **Metrics en data (Prometheus, Power BI)**. Het geldt voor alle clusters en kan alleen lezen.

## 2. De Infinity-plugin

1. Installeer de plugin **Infinity** (`yesoreyeram-infinity-datasource`), bijvoorbeeld met `grafana-cli plugins install yesoreyeram-infinity-datasource`, en herstart Grafana.
2. **Connections → Data sources → Add data source → Infinity**.
3. Bij **Authentication**: kies **Bearer token** en plak het token (`cfa_…`).
4. Bij **Allowed hosts**: `http://192.168.113.153:8080` (het adres van ClusterForge). Infinity stuurt het token alleen naar deze hosts.
5. **Save & test**.

## 3. Een paneel

In een nieuw paneel, met Infinity als bron:

- **Type**: CSV (of JSON), **Parser**: Backend.
- **Source**: URL, **Method**: GET.
- **URL**: bijvoorbeeld `http://192.168.113.153:8080/api/v1/data/uptime_daily?format=csv&columns=day,cluster,uptime_percent`.
- Bij **Columns**: zet `day` op type *Timestamp* (formaat `2006-01-02`) en `uptime_percent` op *Number*.

Om de periode van het dashboard te volgen, gebruik je de variabelen van Grafana in de URL:

```
http://192.168.113.153:8080/api/v1/data/uptime_daily?format=csv&from=${__from:date:iso}&to=${__to:date:iso}
```

`from` en `to` nemen een RFC 3339-tijd; ClusterForge geeft hoogstens 400 dagen per aanvraag.

## Klaar dashboard importeren

[`grafana-dashboard.json`](grafana-dashboard.json) is een dashboard met uptime per cluster, Wat moet ik doen, meldingen en taken per uitkomst, incidenten, Vol binnen, de luidste meldingen per titel, de logins per dag, de afleveringen per meldingskanaal, de back-ups per dag, de certificaten die het eerst verlopen, de agents met hun versie, Wat moet ik doen per dag, de VIP-wissels van de voorbije 24 uur, de accounts met 2FA en Authentik, Toepassen per dag, de mislukte Toepassen per node en de break-glass-logins per dag.

1. **Dashboards → New → Import**, en upload het bestand (of plak de inhoud).
2. Kies bij **Infinity** de bron van stap 2.
3. Bovenaan staat de variabele **ClusterForge** met het adres; pas die aan als jouw server elders staat (en zet hetzelfde adres bij **Allowed hosts**).

Het dashboard volgt de periode rechtsboven (standaard 30 dagen); Wat moet ik doen, Vol binnen, de certificaten, de agents, de VIP-wissels en de accounts tonen altijd de stand nu.

## Handige panelen

| Paneel | Tabel en kolommen | Visual |
| --- | --- | --- |
| Uptime per cluster | `uptime_daily`: `day`, `cluster`, `uptime_percent` | Time series, gegroepeerd op `cluster` |
| Incidenten | `incidents`: `number`, `title`, `severity`, `started_at`, `duration_minutes` | Table |
| Mislukte taken | `jobs_daily`: `day`, `kind`, `status`, `count`, gefilterd op `status = failed` | Bar chart |
| Meldingsruis | `notify_daily`: `day`, `outcome`, `count` | Stacked bar chart per `outcome` |
| Luidste meldingen | `notify_titles`: `title`, `event`, `count`, `held`, met **Group by** op `title` (som) | Table, aflopend op de som |
| Vol binnen | `capacity`: `name`, `location`, `percent`, `days_left`, gesorteerd op `days_left` | Table met kleur op `percent` |
| Afleveringen per kanaal | `notify_channels`: `channel`, `sent`, `failed`, `tests`, met **Group by** op `channel` (som) | Table, `failed` rood vanaf 1 |
| Back-ups per dag | `backups_daily`: `day`, `size_bytes`, `backups`, met **Group by** op `day` (som) | Bar chart in bytes |
| Logins | `logins_daily`: `day`, `outcome`, `count` | Stacked bar chart, `failed` in rood |
| Wat moet ik doen | `attention`: `tone`, `title`, `count`, `since` | Table |
| Wat moet ik doen per dag | `attention_daily`: `day`, `tone`, `max_count` met **Grouping to matrix** (`tone` als kolom) | Bar chart, `red` rood en `amber` oranje |
| VIP-wissels | `vips`: `address`, `cluster`, `owner`, `changes_24h`, aflopend op `changes_24h` | Table, oranje vanaf 1, rood vanaf 3 |
| Accounts | `users`: `username`, `role`, `totp_enabled`, `authentik_linked`, `last_login_at`, zonder uitgeschakelde | Table, `totp_enabled` nee in rood |
| Toepassen per dag | `jobs_daily`: `day`, `kind`, `status`, `count`, gefilterd op `kind = cluster.apply`, **Grouping to matrix** (`status` als kolom) | Stacked bar chart, `failed` rood |
| Mislukte Toepassen per node | `rollouts`: `failed_node`, `cluster`, `status`, `job_id`, gefilterd op `status = failed`, **Group by** `failed_node` en `cluster` met het aantal `job_id` | Tabel, de meeste mislukte bovenaan |
| Break-glass-logins per dag | `events_daily`: `day`, `action`, `count`, gefilterd op `action = auth.break_glass_login` | Bar chart, rood |
| Vastgelopen MariaDB | `db_stuck`: `started_at`, `node`, `cluster`, `reason`, `duration_seconds`, `killed`, `restarted`, `alarm`, `did` | Tabel, de nieuwste bovenaan, `alarm` in het rood |
| Verkeer door de firewall | `flows_hourly`: `src_name`, `dst_name`, `count` | Table of een Sankey-plugin |

Welke kolommen een tabel precies heeft, geeft `GET /api/v1/data`.

## Problemen

| Wat je ziet | Wat het meestal is |
| --- | --- |
| `401` | Token verkeerd, verlopen of ingetrokken. |
| `403` | Het token heeft niet de scope metrics, of geldt maar voor een deel van de clusters. |
| `400` met "onbekende kolom" | De naam in `columns=` bestaat niet; de fout noemt de juiste namen. |
| Infinity weigert de URL | De host staat niet bij **Allowed hosts** van de bron. |
| Lege tabel | Er was niets in de periode, of het onderdeel (OPNsense, Zabbix) is niet ingesteld. |
