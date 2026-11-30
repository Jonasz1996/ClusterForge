# Backlog

Eigen backlog van ClusterForge (opdracht van Jonas, 30/11): punten worden van
boven naar onder afgewerkt, elk als eigen PR met groene CI, gestapeld op de
vorige. Een afgewerkt punt krijgt het PR-nummer en gaat naar "Klaar". Is de
lijst leeg, dan komt er een nieuwe.

Prioriteit: **H** hoog, **M** middel, **L** laag.

Ronde 2 (30/11 avond): punten 1 tot 16 zijn klaar (#216 tot #241); 17 tot 28
zijn de nieuwe lijst.

Ronde 3 (30/11 laat): punten 17 tot 28 zijn klaar (#243 tot #254); 29 tot 40
zijn de nieuwe lijst. Ze komen uit wat de vorige rondes openlieten: de
nieuwe bewaking ook bewaken, wat Jonas nog open had (HAProxy op de
databaseclusters) en wat de wachtrij van CI korter maakt.

Ronde 4 (30/11 nacht): punten 29 tot 40 zijn klaar (#256 tot #267); 41 tot
52 zijn de nieuwe lijst. Ze gaan over Jonas' eigen opstelling (Patroni en
Galera achter HAProxy, Keepalived, PBS) en over sneller en beter meten.

Ronde 5 (30/11 nacht): punten 41 tot 52 zijn klaar (#269 tot #280); 53 tot
64 zijn de nieuwe lijst. Ze vullen gaten die de vorige rondes zichtbaar
maakten: certificaten zitten nog niet in Wat moet ik doen, /metrics kan
meer, en de nieuwe API-functies staan nog niet in de handleiding.

Ronde 6 (30/11 nacht): punten 53 tot 64 zijn klaar (#282 tot #293); 65 tot
76 zijn de nieuwe lijst. Elk punt is eerst nagekeken in de code: het
ontbreekt nog, of er zit een fout in.

Ronde 7 (30/11 nacht): punten 65 tot 76 zijn klaar (#295 tot #306); 77 tot
88 zijn de nieuwe lijst. Ze werken af wat ronde 6 begon (de hashketen naar
buiten brengen, tokens vernieuwen zoals importsleutels) en dichten kleine
gaten in meldingen en bewaking.

Ronde 8 (30/11 nacht): punten 77 tot 88 zijn klaar (#308 tot #324); 89 tot
100 zijn de nieuwe lijst. Ze ronden de API-tokens af (bewerken, gebruik
zien), brengen de hashketen ook over het archief en maken ClusterForge
zelf beter zichtbaar.

Ronde 9 (30/11 nacht): punten 89 tot 100 zijn klaar (#327 tot #347); 101
tot 112 zijn de nieuwe lijst. Ze maken af wat ronde 8 opende: de status
per meldingskanaal en het tokengebruik ook laten waarschuwen, het laatste
gat bij het tellen dichten, en de handleiding bijwerken.

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 101 | Meldingen: een kanaal dat drie keer na elkaar mislukt, geeft een oranje regel in Wat moet ik doen | bewaking | H | Een kapot kanaal valt nu alleen op als je de instellingen opent; dan mis je net de meldingen |
| 102 | Tokengebruik wegschrijven bij het stoppen van de server | bug | M | Wat in de laatste minuut binnenkwam, gaat bij een update verloren (#343) |
| 103 | /metrics: aanvragen per API-token (clusterforge_api_token_requests_total) | bewaking | M | Naast geremd (#335) ook het gewone gebruik voor een scraper |
| 104 | Oranje regel: een token dat in 24 uur in minstens 6 uren geremd werd | bewaking | M | Een dashboard dat te snel vraagt, mist gegevens zonder dat iemand het ziet |
| 105 | Dagoverzicht: API-tokens en importsleutels die binnen een week verlopen | meldingen | M | Nu alleen in Wat moet ik doen; de ochtendmelding zegt het niet |
| 106 | Tokenlijst: de gekende adressen tonen (laatste 5) en met bevestiging wissen | UX | M | #337 onthoudt ze, maar je ziet ze nergens |
| 107 | Importsleutel hernoemen zonder nieuw geheim | UX | M | Zoals API-tokens (#329); nu kan alleen de rem veranderen |
| 108 | Tien routes uit de onbeschreven lijst naar openapi.yaml | docs | M | De lijst uit #317 hoort korter te worden |
| 109 | Traagste routes: fouten van het laatste uur per route | UX | L | Bij de regel uit #347 wil je zien welke route en hoe erg |
| 110 | Echtheid: bij een probleem in het archief de maand tonen | UX | L | Een regel-id zegt weinig als de regel niet meer in het logboek staat |
| 111 | Dagoverzicht: de kop van de logboekketen, zoals de weekmelding | security | L | Elke dag een kop buiten ClusterForge maakt een herrekende keten sneller zichtbaar |
| 112 | API-handleiding: tokengebruik, nieuwe adressen en de rem van importsleutels | docs | L | De handleiding loopt achter op ronde 8 |

## Klaar

| # | Punt | PR |
|---|---|---|
| 1 | Draaiboek: herstelknoppen met bevestiging | #216 |
| 2 | Wekelijks rapport: uptime, updates, back-ups en schijven | #217 |
| 3 | Update-venster met snapshot vooraf en terugdraaien bij een fout | #218 |
| 4 | Capaciteitsplanning: vol binnen X weken | #220 |
| 5 | Zabbix: probleemdetail met geschiedenis en wat ClusterForge ervoor veranderde | #221 |
| 6 | Zabbix: tab Opgelost (24 u / 7 d, met duur) | #223 |
| 7 | Zabbix: meldingen vanaf een ernst, één per probleem plus opgelost | #225 |
| 8 | Zabbix: Escaleren (bericht in Zabbix en melding op alle kanalen) | #227 |
| 9 | Wat moet ik doen sneller: cache van 15 s, leeg na elke wijziging, traagste delen in het log | #232 |
| 10 | Uitloggen ook bij Authentik (end_session_endpoint, aan/uit in de instellingen) | #234 |
| 11 | SMART en slijtage voor gewone nodes (smartctl, alleen lezen, zonder agentupdate) | #236 |
| 12 | Draaiboek: hoofdstukken Dienst plat, hangend slot, vastzittende processen, back-ups spreiden, SSD-slijtage en spelmodus | #237 |
| 13 | Login beschermen: blokkade per gebruikersnaam (10 pogingen) en per adres (30), in logboek, melding en Wat moet ik doen | #238 |
| 14 | Einde-tot-einde-test van de alarmketen: Dienst plat → rode balk → ntfy (stille uren, geen herhaling, Werkt weer) en SMART-fout | #239 |
| 15 | Tijdlijn per cluster: bestond al ("Wat is er veranderd"); nu met 24 u / 7 dagen en storingen en statuswissels ernaast | #240 |
| 16 | Importsleutels (cfi_): vervaldatum, vernieuwen met bevestiging, waarschuwing bij verlopen; API-tokens (cfa_) hadden dat al | #241 |
| 17 | Wat moet ik doen: regel 1 dag of 1 week wegzetten met reden; komt terug als er meer bij komt, na de tijd of met de hand | #243 |
| 18 | Meldingen per kanaal: alles, vanaf waarschuwing of alleen kritiek; Werkt weer gaat naar elk kanaal | #244 |
| 19 | Dagoverzicht om 8 uur als melding: nu plat, uitval en mislukte taken van 24 uur, top 5 van Wat moet ik doen (standaard uit) | #245 |
| 20 | GitOps: een overgeslagen synchronisatie (slot bezet) krijgt een nieuwe ronde; oorzaak van de flaky TestGitOpsApply | #246 |
| 21 | Wat moet ik doen: cache ook leeg na nieuwe gebeurtenissen (taak klaar, statuswissel van node of agent) | #247 |
| 22 | HAProxy-statistiek zonder login: bevinding uit scan (ook /stats, poort 7000 zonder -sV) en pentestimport (http-title), met oplossing | #248 |
| 23 | Capaciteit: geheugen per Proxmox-host (dagpiek uit VictoriaMetrics, anders uit de Proxmox-sync; vol bij 90 %) | #249 |
| 24 | Authentik bewaken: outposts die zich niet melden, certificaten die verlopen en outposts op een andere versie, in Wat moet ik doen en op de pagina Authentik | #250 |
| 25 | Login-blokkades in de database (login_guard): blijven na een herstart en gelden op beide servers van een HA-paar | #251 |
| 26 | Weekrapport afdrukbaar (elk onderdeel een eigen A4 met kop) en maandag 8 u een melding met de cijfers in het kort en de link (standaard uit) | #252 |
| 27 | Logboek naar syslog: RFC 5424 met octet counting over TCP of TLS (eigen CA mogelijk), cursor in de database, testbericht, kaart in Instellingen | #253 |
| 28 | API-handleiding in de app (Instellingen → API-handleiding): import-API en dashboard-API met endpoints en voorbeelden in curl, Python, PowerShell en Go | #254 |
| 29 | Login-blokkade met de hand opheffen: Instellingen → Login-blokkades, met bevestiging en in het logboek; link vanuit Wat moet ik doen | #256 |
| 30 | HAProxy-backends bewaken: DOWN door L7TOUT/L4TOUT/L4CON in Wat moet ik doen, rood als een backend plat ligt (stats-socket of statistiekpagina, alleen lezen) | #257 |
| 31 | Doorsturen naar syslog bewaken: fout langer dan 10 minuten (rood na een uur) of meer dan 1000 regels achter in Wat moet ik doen | #258 |
| 32 | Authentik-outpost die zich niet meldt ook als kritieke melding (Dienst plat), met Werkt weer | #259 |
| 33 | Weekrapport: onderdelen Capaciteit (vol binnen de drempel) en Beveiliging (nieuwe, kritiek/hoog, opgelost, open), ook in de maandagmelding | #260 |
| 34 | CPU per Proxmox-host: piekbelasting per dag en vCPU's tegenover cores | #261 |
| 35 | CI: httpapi-tests in drie delen naast elkaar; nieuwe push stopt de vorige run | #262 |
| 36 | Sinds per regel in Wat moet ik doen (migratie 00201) | #263 |
| 37 | Dagoverzicht en weekmelding meteen sturen, met bevestiging | #264 |
| 38 | API-tokens en importsleutels die 90 dagen niet gebruikt zijn in Wat moet ik doen | #265 |
| 39 | Draaiboekhoofdstukken HAProxy DOWN, Authentik-outpost en syslog | #266 |
| 40 | Logboek exporteren als CSV voor Excel | #267 |
| 41 | Galera niet Synced en Patroni-replica achter in Wat moet ik doen | #269 |
| 42 | VIP dat vaak wisselt in Wat moet ik doen en als melding | #270 |
| 43 | PBS-datastores in Capaciteit, met de geschiedenis van PBS zelf | #271 |
| 44 | Controles van Wat moet ik doen parallel | #272 |
| 45 | Metrics in Prometheus-formaat met token | #273 |
| 46 | Rate limit per API-token | #274 |
| 47 | Weekrapport vergelijkt met de week ervoor | #275 |
| 48 | Zoeken en groeperen in Wat moet ik doen | #276 |
| 49 | Dagoverzicht noemt wat het langst openstaat | #277 |
| 50 | Herinnering bij rode regel na X uur | #278 |
| 51 | Test dat elke route een handler heeft | #279 |
| 52 | Authentik-groepen: weigering beëindigt open sessies | #280 |
| 53 | Let's Encrypt dat niet vernieuwt in Wat moet ik doen | #282 |
| 54 | Metrics per cluster, VIP en certificaat | #283 |
| 55 | API-handleiding met metrics en rate limit | #284 |
| 56 | Dagoverzicht kijkt een week vooruit | #285 |
| 57 | Tests voor de migraties, met rondrit | #286 |
| 58 | Tokenlijst toont geremde aanvragen; scopes-bug opgelost | #287 |
| 59 | Weekrapport als CSV | #288 |
| 60 | Wat moet ik doen kopiëren als tekst | #289 |
| 61 | Wat moet ik doen: sneltoets z, Esc en aria | #290 |
| 62 | PBS-datastore zonder geslaagde verify in 30 dagen | #291 |
| 63 | Metrics van de server zelf (database, VictoriaMetrics, proces) | #292 |
| 64 | Logboek: Authentik-wijzigingen beschreven en filterbaar | #293 |
| 65 | Dagoverzicht, weekmelding en herinnering wachten tot na de stille uren | #295 |
| 66 | openapi.yaml op /api/openapi.yaml, link in de API-gids | #296 |
| 67 | Histogram per API-route in /metrics | #297 |
| 68 | Test op uitleg per attentie-id; AI-verslag en Prod-regel kregen er een | #298 |
| 69 | Rem per cfi_-sleutel (30 meteen, daarna 1/s) | #299 |
| 70 | /health zegt of VictoriaMetrics antwoordt (degraded, blijft 200) | #300 |
| 71 | API-tokens die binnen 14 dagen verlopen in Wat moet ik doen | #301 |
| 72 | clusterforge_node_up{node,cluster,lifecycle,status} | #302 |
| 73 | Weekrapport telt wegzettingen en herinneringen | #303 |
| 74 | Geremde cfa_/cfi_-sleutel in het logboek (1× per uur) | #304 |
| 75 | Hashketen over het logboek (migratie 00203), Logboek → Echtheid | #305 |
| 76 | Per kanaal: dag-/weekoverzicht en herinneringen altijd/nooit/volgens niveau | #306 |
| 77 | API-tokens vernieuwen (nieuw geheim, zelfde scope) | #308 |
| 78 | Testmelding per kanaal | #309 |
| 79 | Importsleutels tonen N× geremd | #310 |
| 80 | Kop van de logboekketen in weekmelding en weekrapport | #311 |
| 81 | Logboekketen in /metrics | #312 |
| 82 | Oranje regel als zegelen een uur achterloopt | #313 |
| 83 | Traagste API-routes bij ClusterForge zelf | #314 |
| 84 | /health zegt of NATS werkt | #316 |
| 85 | Test: route zonder beschrijving faalt (lijst van 78 mag alleen krimpen) | #317 |
| 86 | Herinnering elke 24 uur herhalen (keuze) | #320 |
| 87 | API-gids: /health en hashketen; openapi.yaml-link hersteld | #321 |
| 88 | Rem per API-token: normaal of ruim (migratie 00204) | #324 |
| 89 | Vijf routes in openapi.yaml; lijst uit #317 korter | #327 |
| 90 | Archief nagekeken per regel; archive_changed/archive_missing | #328 |
| 91 | PATCH /api-tokens/{id} + knop Wijzigen | #329 |
| 92 | Status per kanaal (migratie 00205) | #334 |
| 93 | Counter api_token_rate_limited_total | #335 |
| 94 | Drie badges bovenaan ClusterForge zelf | #336 |
| 95 | known_ips (migratie 00206) + api_token.new_ip | #337 |
| 96 | "(al 5 uur rood)" achter elke regel | #338 |
| 97 | Ruime rem voor cfi_ (migratie 00207) | #341 |
| 98 | Kaart API-tokens + CSV (migratie 00208) | #343 |
| 99 | GET /audit/integrity/seals + link in Echtheid | #346 |
| 100 | Regel api-route-errors (laatste uur) | #347 |
