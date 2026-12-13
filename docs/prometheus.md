# Prometheus koppelen

ClusterForge geeft zijn eigen stand op `GET /api/v1/metrics`, in het tekstformaat van Prometheus. Prometheus, VictoriaMetrics (vmagent) of Zabbix kunnen die lezen. Dit zijn de stappen, van token tot alarm.

Wat er allemaal in staat, met uitleg per metriek, toont ClusterForge zelf onder **Instellingen → API → Metrics (Prometheus)**. Die lijst blijft bij: een test in de code faalt zodra er een metriek bijkomt die daar niet uitgelegd wordt.

> De metrics van de nodes zelf (CPU, geheugen, schijven, netwerk) staan niet op `/metrics`. Die stuurt de agent naar de VictoriaMetrics van ClusterForge, met de namen van node_exporter; zie [Monitoring in de handleiding](handleiding.md#monitoring).

## 1. Een token met scope metrics

1. Ga naar **Instellingen → API-tokens** en kies **Token maken**.
2. Kies bij **Waarvoor**: **Alleen metrics (Prometheus)**. Zo'n token geldt altijd voor alle clusters en kan niets anders: geen dashboard, geen pentest-inventaris, niets schrijven.
3. Kopieer het token meteen (het begint met `cfa_`). ClusterForge toont het daarna niet meer.

Onder het token staat meteen een scrape-job met het juiste adres en het token erin. Die kun je overnemen; hieronder staat hij uitgelegd.

Een token zonder scope metrics, of een token dat maar voor een paar clusters geldt, krijgt `403`.

## 2. De scrape-job

In `prometheus.yml` (of de `scrape_configs` van vmagent):

```yaml
scrape_configs:
  - job_name: clusterforge
    metrics_path: /api/v1/metrics
    scheme: http                 # https als ClusterForge achter een proxy met certificaat staat
    scrape_interval: 60s
    authorization:
      credentials: cfa_...       # het token uit stap 1
    static_configs:
      - targets: ["192.168.113.153:8080"]
```

Een keer per minuut is genoeg: de meeste cijfers veranderen niet sneller. Liever geen token in een bestand dat in git staat: zet het in een apart bestand met `credentials_file: /etc/prometheus/clusterforge.token`.

Herlaad Prometheus (`curl -X POST http://prometheus:9090/-/reload` of een herstart) en kijk bij **Status → Targets**: `clusterforge` staat op UP.

## 3. Controleren

Met de hand, vanaf de Prometheus-server:

```sh
curl -s -H "Authorization: Bearer cfa_..." http://192.168.113.153:8080/api/v1/metrics | head
```

Je krijgt regels zoals `clusterforge_clusters{status="healthy"} 4`. Krijg je `401`, dan klopt het token niet of is het verlopen; `403` betekent een token zonder scope metrics; `429` betekent dat het token te vaak vraagt.

ClusterForge houdt zelf bij wanneer `/metrics` laatst gelezen werd. Leest Prometheus het een halfuur niet meer, terwijl het eerder wel lukte, dan staat in **Wat moet ik doen**: "Prometheus leest /metrics niet meer".

## 4. Alarmen

Onder **Instellingen → API → Metrics (Prometheus) → Voorbeelden van alarmen** staat een volledig regelbestand. Kies **Downloaden als clusterforge-alerts.yml** en zet het naast `prometheus.yml`:

```yaml
rule_files:
  - clusterforge-alerts.yml
```

Controleer het bestand met `promtool check rules clusterforge-alerts.yml` en herlaad Prometheus. De alarmen staan dan bij **Alerts**. Elk alarm heeft een label `severity` (`critical` of `warning`) en een korte `summary` in het Nederlands, zodat Alertmanager ze kan routeren. Pas de drempels gerust aan: het zijn voorbeelden.

Voor de geschiedenis als tabellen (uptime per dag, incidenten, verkeer door de firewall) in Power BI of Excel: zie [Data in Power BI of Excel](powerbi.md).

Alertmanager zelf instellen valt buiten ClusterForge. Wil je geen Alertmanager, dan stuurt ClusterForge zijn eigen meldingen al via de kanalen onder **Instellingen → Meldingen**; de alarmen in Prometheus zijn dan een tweede vangnet, bijvoorbeeld voor `ClusterForgeWeg` (ClusterForge zelf is plat en kan dus zelf niets melden).

## 5. Grafana

Wil je ook de geschiedenis als tabellen (uptime per dag, incidenten, meldingen, capaciteit) zonder extra database, zie [ClusterForge in Grafana](grafana.md).

Voeg Prometheus (of VictoriaMetrics) toe als databron en maak panelen op de `clusterforge_…`-metrieken. Handige eerste panelen:

- `clusterforge_clusters` per `status`: hoeveel clusters gezond, verminderd of plat zijn.
- `clusterforge_attention_items` per `tone`: hoeveel er in Wat moet ik doen staat.
- `clusterforge_backup_guests` per `freshness`: VM's met een verse, oude of geen back-up.
- `sum by (route) (rate(clusterforge_http_request_duration_seconds_count[5m]))`: hoe druk de API is.
- `clusterforge_notify_outcomes_24h` per `outcome`: hoeveel meldingen los weggingen en hoeveel gebundeld of tegengehouden werden. Stijgt `limited`, dan is er iets te luid (zie Instellingen → Meldingen → Ruis).

## Problemen

| Wat je ziet | Wat het meestal is |
| --- | --- |
| Target DOWN met `401 Unauthorized` | Token verkeerd gekopieerd, verlopen of ingetrokken. Maak een nieuw of vernieuw het bij Instellingen → API-tokens. |
| Target DOWN met `403 Forbidden` | Het token heeft niet de scope metrics, of geldt maar voor een deel van de clusters. |
| Target DOWN met `context deadline exceeded` | Prometheus bereikt poort 8080 niet: firewall, VLAN of verkeerd adres. Probeer de curl uit stap 3 vanaf dezelfde machine. |
| Een metriek ontbreekt | Sommige metrieken staan er alleen als het onderdeel ingesteld is (Zabbix, CrowdSec, OPNsense, Kubernetes, syslog). Zonder iets om te meten schrijft ClusterForge ze niet. |
