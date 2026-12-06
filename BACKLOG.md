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

Ronde 10 (30/11 nacht): punten 101 tot 112 zijn klaar (#350 tot #369);
113 tot 124 zijn de nieuwe lijst. Ze houden de stapel groen, ruimen het
nieuwe tokengebruik op tijd op, brengen meldingskanalen en routefouten
naar Prometheus en geven importsleutels wat API-tokens al hebben.

Ronde 11 (30/11 nacht): punten 113 tot 124 zijn klaar (#372 tot #387, 116
vervallen); 125 tot 136 zijn de nieuwe lijst. Ze geven importsleutels de
rest van wat API-tokens hebben, letten op gelekte sleutels en logins van
een onbekend adres, en brengen incidenten en taken naar Prometheus.

Ronde 12 (1/12 nacht): punten 125 tot 136 zijn klaar (#389 tot #399, 134
vervallen); 137 tot 148 zijn de nieuwe lijst. Ze ronden de logins af
(adressen per gebruiker, cijfers) en brengen capaciteit, schijfslijtage,
agents en back-ups naar Prometheus.

Ronde 13 (1/12 nacht): punten 137 tot 148 zijn klaar (#401 tot #412); 149
tot 160 zijn de nieuwe lijst. Ze brengen de laatste stukken bewaking naar
Prometheus (beveiliging, updates, HAProxy, agents), laten vergeten
update-snapshots opvallen en verhuizen vijf groepen routes naar de
OpenAPI-beschrijving.

Ronde 14 (1/12 nacht): punten 149 tot 160 zijn klaar (#414 tot #426, 153
vervallen); 161 tot 172 zijn de nieuwe lijst. Ze brengen wat Wat moet ik
doen al bewaakt (databases, VIP's, syslog, loginblokkades, back-upcontroles)
ook naar Prometheus, zetten nieuwe kritieke bevindingen in het dagoverzicht
en verhuizen de volgende groepen routes naar de OpenAPI.

Ronde 15 (1/12 nacht): punten 161 tot 172 zijn klaar (#428 tot #439); 173
tot 184 zijn de nieuwe lijst. De stapel tot en met ronde 12 staat sinds #440
op main. Deze ronde bewaakt /metrics zelf (een fout als het dubbele
voorvoegsel van #431 mag niet meer kunnen), verhuist de laatste routes met
een sessie naar de OpenAPI en brengt Zabbix, drift en failovertests naar
Prometheus.

Ronde 16 (1/12 nacht): punten 173 tot 184 zijn klaar (#442 tot #453);
185 tot 196 zijn de nieuwe lijst. Alle sessieroutes staan nu in de
OpenAPI. Deze ronde brengt de overige bewaakte systemen (publicatie,
CrowdSec, Kubernetes, OPNsense) naar Prometheus, zet Zabbix en
failovertests in de rapporten, en zorgt dat de API-gids niet achterop raakt.

Ronde 17 (1/12 nacht): punt 196 is klaar; eerst kwam Jonas' eigen ronde
(#467 stapel naar main, #468 data voor Power BI, #469 Zabbix-dashboards,
#470 meldingen zonder ruis). 197 tot 208 zijn de nieuwe lijst: ze werken
die drie punten verder af.

Ronde 18 (1/12 nacht): punten 197 tot 208 zijn klaar (#472 tot #481,
203 en 206 vervallen); 209 tot 220 zijn de nieuwe lijst. Ze ronden de
Zabbix-dashboards en de data-export af en brengen het dempen ook naar
Prometheus.

Ronde 19 (1/12 nacht): punten 209 tot 220 zijn klaar (#482 tot #492,
210 uitgesteld tot de sleutels van Galera en Patroni bekend zijn). 221 tot
232 zijn de nieuwe lijst: dempen per titel, meer data voor Power BI en een
Grafana-dashboard om te importeren.

Ronde 20 (1/12 vroeg): punten 221 tot 232 zijn klaar (#493 tot #505;
#504 herstelt een testfout van #503). 233 tot 244 zijn de nieuwe lijst:
de data verder afronden, meldingen per cluster en het dashboard in Grafana
uitbreiden.

Ronde 21 (1/12 ochtend): punten 233 tot 244 zijn klaar (#506 tot #517).
245 tot 256 zijn de nieuwe lijst: de stille kant van het dempen zichtbaar
maken, meer uit de bestaande data halen en wat Jonas bij de test van deze
rondes het eerst zal tegenkomen.

Ronde 22 (1/12 ochtend): punten 245 tot 256 zijn klaar (#519 tot #530).
257 tot 268 zijn de nieuwe lijst: de laatste stukken inventaris als tabel,
het Grafana-dashboard aanvullen en de meldingen per kanaal beter volgen.

Ronde 23 (1/12 ochtend): punten 257 tot 268 zijn klaar (#531 tot #550), met
daartussen Jonas' punten 269 tot 274 (recepten bijwerken met back-up). 275
tot 286 zijn de nieuwe lijst: wat er bij het bijwerken van recepten nog
openligt, en de nieuwe data zichtbaar maken.

Ronde 24 (1/12 ochtend): punten 275 tot 288 zijn klaar (#551 tot #564), met
Jonas' SSO-principe als 288. 289 tot 300 zijn de nieuwe lijst: de
health-check na elke herstart die Jonas vroeg, het SSO-principe afwerken en
het bijwerken van recepten opvolgen.

Ronde 25 (1/12 voormiddag): punten 289 tot 300 zijn klaar (#565 tot #575 en
deze). Een health-check na elke herstart bij cssthema, VaultX en
Authentik, Authentik terugzetten met commando's, en het SSO-principe
afgewerkt (accounts, aanmeldpagina, data, metriek en docs). 301 tot 312
zijn de nieuwe lijst: wat er na een mislukte update te doen is zichtbaar
maken, 2FA opvolgen en Toepassen meten.

Ronde 26 (1/12 middag): punten 301 tot 312 zijn klaar (#577 tot #587 en
deze). Beheerders zonder 2FA in Wat moet ik doen en de weekmelding, de
laatste login per account, de weg terug na een mislukte update op de
taak en in het draaiboek, Toepassen gemeten (data, metriek, Grafana) en
een eerlijkere status bij Authentik, cssthema en VaultX. 313 tot 324 zijn
de nieuwe lijst: accounts verder beheren vanuit de GUI en Toepassen per
node opvolgen.

Lokale gebruikers met rollen (Jonas 1/12, voorrang): ClusterForge heeft
enkel de lokale gebruiker jonas. Voor break-glass en de overstap naar SSO
zijn meerdere lokale gebruikers met rollen nodig (beheerder, alleen-lezen,
break-glass). 325 tot 331 gaan vóór de rest van ronde 26; 314 gaat op in
329. Principe: Authentik is een toevoeging, de lokale login blijft altijd
werken, ook als Authentik plat ligt.

Ronde 27 (1/12 middag): de lokale gebruikers met rollen van Jonas (325 tot
331, #591 tot #598) en de rest van ronde 26 (313 tot 324, #589 tot #608)
zijn klaar: accounts aanmaken, rol wijzigen, herstellen en uitschakelen in
de GUI, een break-glass-account (migratie 00223) met kritieke melding,
bewaking en weekrapport, en Toepassen per node en per cluster opgevolgd.
332 tot 343 zijn de nieuwe lijst: de noodweg ook bewaken als Authentik
zelf plat ligt, de accounts in data en Grafana, en een flake in de tests.

Ronde 28 (1/12 namiddag): punten 332 tot 343 zijn klaar (#609 tot #619 en
deze). De loginpagina en Wat moet ik doen weten wanneer Authentik niet
antwoordt, de noodweg wordt bewaakt (alarmen, Grafana, data), accounts
tonen openstaande tijdelijke wachtwoorden, de CLI kent user list en user
break-glass, een test houdt kijkers alleen-lezen, en een zeldzame deadlock
bij uitrollen is weg. 344 tot 355 zijn de nieuwe lijst: de overstap naar
Authentik begeleiden, accounts verder beheren en Toepassen meten in tijd.

Ronde 29 (1/12 namiddag): punten 344 tot 355 zijn klaar (#621 tot #632 en
deze). De overstap naar Authentik heeft een stappenplan, accounts hebben een
notitie, sessies van een ander account kunnen eruit, de CLI maakt accounts
aan, Toepassen wordt gemeten in tijd (venster, metriek, alarm, weekrapport)
en account_events staat in de data. Tussendoor kwam op vraag van Jonas het
zelfherstel van vastgelopen MariaDB (#631). 356 tot 367 zijn de nieuwe
lijst: dat zelfherstel zichtbaar en meetbaar maken.

Migraties (1/12): de thread van cssthema gebruikte op main ook 00188 tot
00193. Bij het samenvoegen met main schoven de migraties van deze stapel zes
nummers op: 00188 tot 00210 werden 00194 tot 00216 (de nummers in de lijst
hieronder zijn de oude). De volgende vrije migratie is 00226 (00225 vastgelopen MariaDB, 00224 notitie per account, 00223 break-glass, 00222 Authentik koppelen in de instellingen, 00221 snapshot vóór Toepassen per cluster, 00220 attention_daily, 00217 is het meldingenlogboek van #470, 00218 de afleveringen per kanaal, 00219 snapshot standaard aan in het updatebeleid).

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 368 | Authentik-specificatie: `idle_session_timeout = 120s` op de PostgreSQL-rol authentik (vanaf 2025.10 geen Redis; ~100 idle verbindingen per node) | recept | H | Opdracht Jonas 1/12: max_connections (300) liep vol, Authentik gaf fout 500. Na de tokenstop als eerste. |
| 369 | Zelfherstel PostgreSQL-verbindingen voor elke app met PostgreSQL: bewaken dat max_connections niet volloopt, idle verbindingen afbreken, alarm (zoals het MariaDB-zelfherstel) | db | H | Opdracht Jonas 1/12, samen met 368; commit melden als het op main staat. |
| 370 | CrowdSec: apps op een agent herkennen (bv. Authentik, NPM) en automatisch de juiste collecties en parsers installeren, gelijk op alle nodes van een cluster, met alarm als een parser 0 regels herkent | crowdsec | H | Opdracht Jonas 1/12: wat met de hand gebeurt, moet automatisch. Na de tokenstop, direct na 368-369. |
| 371 | Snelle echte check (health met schrijftest, 1-2 s, fall 3) ook voor de andere HA-templates (authentik, npm, homepage, vaultx, cssthema, rustdesk, media-platform, home-assistant, postfix) | ha | H | HA 6/12 punt 3: ClusterForge zelf heeft het sinds #652; een vastgelopen host gaf 2/12 bij de andere clusters ook trage failover. Per template de bestaande check en timeouts nakijken (media: fall 6 x timeout 30). |
| 364 | Knop: automatische mariadb-upgrade terugzetten (met bevestiging) | gui | L | De drop-in moet ongedaan te maken zijn. |
| 365 | Draaiboek: alarm vastgelopen MariaDB, wat je zelf doet | docs | M | Als ClusterForge niet meer ingrijpt. |
| 366 | Test met echte Galera: kill met wsrep_on=OFF op een Joined node | test | M | De fake-agent bewijst niet dat MariaDB het echt toelaat. |
| 367 | API-gids: metrieken, tabellen en alarmen van ronde 29, en lijst ronde 30 | docs | L | Elke ronde afsluiten. |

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
| 101 | Regel notify-channel-failing na 3 fouten | #350 |
| 102 | Server.Flush na Shutdown | #352 |
| 103 | Counter api_token_requests_total | #353 |
| 104 | Regel api-token-limited (6 van 24 uur) | #355 |
| 105 | Regel "sleutel verloopt" in het dagoverzicht | #356 |
| 106 | known_ips in de lijst + wissen | #359 |
| 107 | PATCH met name + knop hernoemen | #360 |
| 108 | 10 routes uit de lijst van #317 | #361 |
| 109 | failing in /self/routes + blok in de kaart | #363 |
| 110 | Problem.month + tekst in Echtheid | #366 |
| 111 | Ketenkop in het dagoverzicht | #367 |
| 112 | Kaart Toezicht op sleutels | #369 |
| 113 | Storingstest van drie stappen: venster van 5 s | #372 |
| 114 | api_token_usage opruimen na 400 dagen | #373 |
| 115 | Prometheus: status en mislukkingen per meldingskanaal | #374 |
| 116 | Prometheus: 5xx per route (bestond al: `clusterforge_http_request_duration_seconds_count{code="5xx"}`) | vervalt |
| 117 | API-tokens: gebruik per dag (14 dagen) in de lijst | #375 |
| 118 | Importsleutels: nieuw adres melden | #376 |
| 119 | Importsleutels: gebruik per dag en in het weekrapport | #377 |
| 120 | Dagoverzicht: geremde sleutels en routefouten | #378 |
| 121 | Zes routes in openapi.yaml (capaciteit, slijtage, remmen, spelmodus) | #384 |
| 122 | ClusterForge zelf: wanneer /metrics laatst gelezen werd | #385 |
| 123 | Aandacht: /metrics niet meer gelezen | #386 |
| 124 | API-gids: alle Prometheus-metrics op een rij | #387 |
| 125 | Importsleutels: gekende adressen tonen en wissen | #389 |
| 126 | Importsleutels: gebruik per dag (14 dagen) in de lijst | #390 |
| 127 | Aandacht: sleutel vanaf veel nieuwe adressen | #391 |
| 128 | Login vanaf een nieuw adres in het logboek | #392 |
| 129 | Meldingen: login vanaf een nieuw adres naar je telefoon | #393 |
| 130 | Dagoverzicht: nieuwe adressen van sleutels en logins | #394 |
| 131 | Prometheus: open incidenten per ernst | #395 |
| 132 | Prometheus: mislukte taken van 24 uur | #396 |
| 133 | Prometheus: verloop per API-token en importsleutel | #397 |
| 134 | Meldingen: alle kanalen tegelijk testen (bestond al: knop "Testmelding sturen") | vervalt |
| 136 | API-gids: nieuwe metrics en alarmen | #398 |
| 135 | Vier routes in openapi.yaml (update-snapshots, spelmodus) | #399 |
| 137 | Gebruikers: gekende adressen tonen en wissen | #401 |
| 138 | Prometheus logins 24u per uitkomst | #402 |
| 139 | Prometheus dagen tot vol per schijf | #403 |
| 140 | Prometheus schijfslijtage | #404 |
| 141 | Prometheus agents met oudere versie | #405 |
| 142 | Prometheus laatste geslaagde back-up | #406 |
| 143 | Prometheus update-snapshots | #407 |
| 144 | Weekrapport logins nieuwe adressen | #408 |
| 145 | Dagoverzicht mislukte logins | #409 |
| 146 | Sessies label nieuw adres | #410 |
| 147 | Volgende routes openapi | #411 |
| 148 | API-gids ronde 12 | #422 (was #412) |
| 149 | Prometheus open beveiligingsbevindingen | #414 |
| 150 | Prometheus openstaande updates per node | #415 |
| 151 | Prometheus HAProxy-backends per stand | #416 |
| 152 | Prometheus seconden sinds een agent zich meldde | #417 |
| 153 | Wat moet ik doen: oude update-snapshots (bestond al: regel update-snapshots, ouder dan twee weken) | vervalt |
| 154 | Weekrapport update-snapshots die bleven staan | #418 |
| 155 | Routes in openapi: vervangingen | #423 (was #419) |
| 156 | Routes in openapi: onderhoud | #420 |
| 157 | Routes in openapi: resources | #421 |
| 158 | Routes in openapi: thuisapps | #424 |
| 159 | Routes in openapi: TrueNAS | #425 |
| 160 | API-gids ronde 13 | #426 |
| 161 | Prometheus databaseclusters | #428 |
| 162 | Prometheus VIP-wissels per cluster | #429 |
| 163 | Prometheus syslog-doorsturen dat faalt | #430 |
| 164 | Prometheus loginblokkades | #431 |
| 165 | Prometheus herstelrepetitie per cluster | #432 |
| 166 | Dagoverzicht nieuwe bevindingen | #433 |
| 167 | OpenAPI week en weekrapport | #434 |
| 168 | OpenAPI zabbix-problem en auto-changes | #435 |
| 169 | OpenAPI deploy/failed en deploy/network | #436 |
| 170 | OpenAPI mailrelay en params/reveal | #437 |
| 171 | OpenAPI nodes/{id}/pentest | #438 |
| 172 | API-gids ronde 14 | #442 |
| 173 | Test Prometheus-tekst | #442 |
| 174 | OpenAPI /self | #443 |
| 175 | OpenAPI aiverslag | #444 |
| 176 | OpenAPI runbook-steps, vip-advice, game-mode | #445 |
| 177 | OpenAPI pve/console | #446 |
| 178 | Dagoverzicht bewaking | #447 |
| 179 | Weekrapport loginblokkades | #448 |
| 180 | Weekrapport back-upcontrole per cluster | #449 |
| 181 | Prometheus Zabbix | #450 |
| 182 | Prometheus drift | #451 |
| 183 | Prometheus failovertest | #452 |
| 184 | API-gids ronde 15 | #453 |
| 185 | Test metrieken in API-gids | #455 |
| 186 | Dagoverzicht Zabbix | #456 |
| 187 | Weekrapport Zabbix | #457 |
| 188 | Weekrapport failovertest per cluster | #458 |
| 189 | Prometheus publicatie | #459 |
| 190 | Prometheus CrowdSec | #460 |
| 191 | Prometheus Kubernetes | #461 |
| 192 | Prometheus OPNsense CARP | #462 |
| 193 | Wat moet ik doen: back-upcontrole | #463 |
| 194 | Voorbeeldalarmen als bestand | #465 |
| 195 | Handleiding Prometheus | #466 |
| 196 | API-gids ronde 16 | #471 |
| 197 | Prometheus: meldingen per uitkomst | #472 |
| 198 | Overzichten noemen de meldingsruis | #473 |
| 199 | Dempen voor 24 uur of 7 dagen | #474 |
| 200 | Wat moet ik doen: melding te vaak | #475 |
| 201 | Stille uren per kanaal | #476 |
| 202 | Data-export: meldingen per dag | #477 |
| 203 | OpenAPI: /data beschrijven | vervallen: de OpenAPI beschrijft de routes met een sessie; tokenroutes zoals /metrics en /pentest/nodes staan in de API-gids en docs/powerbi.md |
| 204 | Handleiding Power BI: maandrapport | #478 |
| 205 | Zabbix-dashboards: grenzen ook naar beneden (statuspaneel met drempels bestond al) | #479 |
| 206 | Zabbix-dashboards: exporteren en importeren | vervallen: bestond al (Dashboards → Exporteren, Importeren) |
| 207 | Zabbix: van een host naar zijn dashboard | #480 |
| 208 | API-gids ronde 17 | #481 |
| 209 | Zabbix-dashboards: problemen van de gekozen host | #482 |
| 210 | Zabbix-dashboards: sjabloon Databases | uitgesteld: eerst nakijken welke Galera- en Patroni-templates (en dus keys) Jonas' Zabbix gebruikt; een sjabloon met verkeerde keys toont niets |
| 211 | Zabbix-dashboards: tabellen verversen mee (verborgen tabblad pauzeerde al) | #483 |
| 212 | Data-export: Wat moet ik doen | #484 |
| 213 | Data-export: capaciteit | #485 |
| 214 | Data-export: kolommen kiezen | #486 |
| 215 | Handleiding: ClusterForge in Grafana | #487 |
| 216 | Prometheus: gedempte meldingen | #488 |
| 217 | Prometheus: lezingen van /data per tabel | #489 |
| 218 | Bundelbericht linkt naar Wat moet ik doen | #490 |
| 219 | Ruis: luidste titels per soort | #491 |
| 220 | API-gids ronde 18 (Grafana en lezingen bij Data) | #492 |
| 221 | Meldingen: één titel dempen | #493 |
| 222 | Ruis: periode 24 uur, 7 of 30 dagen | #494 |
| 223 | Weekrapport noemt de luidste titel | #495 |
| 224 | Data: tabel notify_titles | #496 |
| 225 | Data: tabel logins_daily | #497 |
| 226 | Data: tabel jobs | #498 |
| 227 | Prometheus: afgekapte /data-antwoorden | #499 |
| 228 | Wat moet ik doen: rapport leest /data niet meer | #500 |
| 229 | Grafana: voorbeelddashboard om te importeren | #501 |
| 230 | Zabbix-dashboards: grafiek als CSV | #502 |
| 231 | API-gids: alarmen per groep | #503 |
| 232 | API-gids ronde 19 (Grafana-dashboard) en ronde 20 | #505 |
| 233 | Data: tabel notify_channels | #506 |
| 234 | Data: tabel backups_daily | #507 |
| 235 | Data: incidents met notitie over de oorzaak | #508 |
| 236 | Meldingen: per cluster dempen | #509 |
| 237 | Ruis: link naar het logboek per soort | #510 |
| 238 | Wat moet ik doen: al 30 dagen gedempt | #511 |
| 239 | Grafana-dashboard: luidste meldingen | #512 |
| 240 | Grafana-dashboard: logins | #513 |
| 241 | Prometheus: duur van /data per tabel | #514 |
| 242 | Zabbix-dashboards: tabel als CSV | #515 |
| 243 | Docs: maandrapport met jobs, logins en ruis per titel | #516 |
| 244 | API-gids ronde 20 (Meldingen en ruis) en ronde 21 | #517 |
| 245 | Gedempt cluster op de clusterpagina | #519 |
| 246 | Overzichten noemen wat gedempt is | #520 |
| 247 | Data: tabel muted | #521 |
| 248 | Data: tabel agents | #522 |
| 249 | Data: tabel certificates | #523 |
| 250 | Prometheus: gedempt per soort demping | #524 |
| 251 | Grafana-dashboard: afleveringen per kanaal | #525 |
| 252 | Grafana-dashboard: back-ups per dag | #526 |
| 253 | Ruis: laatste tijdstip per titel | #527 |
| 254 | Zabbix-dashboards: probleempaneel als CSV | #528 |
| 255 | Docs: meldingen in één pagina | #529 |
| 256 | API-gids ronde 21 en ronde 22 | #530 |
| 257 | Data: tabel `vips` | #531 |
| 258 | Data: tabel `updates` | #532 |
| 259 | Data: tabel `findings` | #533 |
| 260 | Grafana-paneel Certificaten | #534 |
| 261 | Grafana-paneel Agents | #535 |
| 262 | Laatste 5 afleveringen per kanaal | #536 |
| 263 | Prometheus: afleveringen per kanaal in 24 uur | #537 |
| 264 | Ruis als CSV | #538 |
| 265 | Data: zabbix_problems met tags | #539 |
| 266 | docs/README.md | #540 |
| 269 | cssthema: nieuwe versie met back-up, rolling bouwen en terugzetten | #541 |
| 270 | Alle recepten: snapshot vóór Toepassen en updates, terugzetten in de GUI | #543 |
| 271 | cssthema: worker start mee na een herstart van de api | #545 |
| 274 | App-recepten: versie bouwt rolling met back-up (vaultx, authentik, test) | #546 |
| 272 | cssthema: parameter Aanmelden (geen, lokaal, oidc) | #547 |
| 273 | cssthema: cssthema-account op elke node | #548 |
| 267 | Data: tabel `attention_daily` | #549 |
| 268 | API-gids ronde 22 en ronde 23 | #550 |
| 275 | Toepassen: herstarten na een wijziging loopt mee als een bestand verandert | #551 |
| 276 | Homepage: dump vóór een nieuwe versie | #552 |
| 277 | Authentik: dump vóór nieuw image | #553 |
| 287 | Homepage: dump terugzetten | #554 |
| 278 | Snapshot vóór Toepassen per cluster | #555 |
| 288 | SSO: Authentik alleen expliciet koppelen | #557 |
| 279 | Update-snapshots: per cluster + taak opruimen | #558 |
| 280 | Data: tabel update_snapshots | #559 |
| 281 | Prometheus: mislukte snapshots vóór Toepassen | #560 |
| 282 | Grafana: Wat moet ik doen per dag | #561 |
| 283 | Grafana: VIP-wissels | #561 |
| 284 | Docs: recepten bijwerken en terugdraaien | #562 |
| 285 | Data: tabel rollouts | #563 |
| 286 | API-gids ronde 23 + lijst ronde 24 | #564 |
| 289 | cssthema en VaultX wachten na herstart op gezond | #565 |
| 290 | Authentik wacht na nieuw image op ready | #566 |
| 291 | Toepassen toont de back-up vooraf per recept | #567 |
| 292 | Authentik terugzetten met commando's over alle nodes | #568 |
| 293 | Accounts: Authentik gekoppeld + ontkoppelen door beheerder | #569 |
| 294 | Aanmelden: na geweigerde Authentik-login meteen lokaal | #570 |
| 295 | Datatabel users | #571 |
| 296 | Prometheus: accounts zonder 2FA en gekoppeld | #572 |
| 297 | Docs: aanmelden | #573 |
| 298 | Weekrapport: Toepassen en mislukte snapshots | #574 |
| 299 | Wat moet ik doen: oude update-snapshots met leeftijd | #575 |
| 300 | API-gids ronde 24 + lijst ronde 25 | #576 |
| 301 | Wat moet ik doen: beheerder zonder 2FA | #577 |
| 302 | Accounts: laatste login en nooit aangemeld | #578 |
| 303 | Logboek: snelfilter Aanmelden en accounts | #579 |
| 304 | Taakdetail: weg terug na mislukte herstart op nieuwe versie | #580 |
| 305 | Draaiboek: Terugdraaien na een update | #581 |
| 306 | Grafana: Accounts en Toepassen per dag | #582 |
| 307 | Data rollouts: failed_step en failed_node | #583 |
| 308 | Prometheus: rollouts_7d | #584 |
| 309 | Weekmelding: beheerders zonder 2FA | #585 |
| 310 | Authentik status: image en vergrendeling | #586 |
| 311 | cssthema en VaultX status: draait de gebouwde commit | #587 |
| 312 | API-gids ronde 25 + lijst ronde 26 | #588 |
| 313 | Accounts uitschakelen/inschakelen | #589 |
| 325 | Lokale gebruiker aanmaken in de GUI | #591 |
| 326 | Rol wijzigen in de GUI | #593 |
| 327 | Break-glass-account (migratie 00223) | #594 |
| 328 | Wat moet ik doen + metriek: break-glass bewaken | #595 |
| 329 | Herstel van een ander account in de GUI (en 314) | #596 |
| 330 | Test + docs: lokale login als Authentik plat ligt, break-glass | #597 |
| 331 | Break-glass-logins in het weekrapport | #598 |
| 315 | Wat moet ik doen: accounts 90 dagen zonder login | #599 |
| 319 | Prometheus: accounts zonder login in 90 dagen | #600 |
| 316 | Homepage status: draait de gebouwde commit | #601 |
| 317 | Toepassen-venster: de laatste mislukte Toepassen | #602 |
| 318 | Taken: filter Toepassen | #603 |
| 320 | Grafana: mislukte Toepassen per node | #604 |
| 321 | Docs: status-commando's en health-check na herstart | #605 |
| 322 | Draaiboek: alarm nieuwe versie start niet gezond | #606 |
| 323 | Weekrapport: mislukte Toepassen per cluster | #607 |
| 324 | API-gids ronde 26 en lijst ronde 27 | #608 |
| 332 | Loginpagina: lokale login open als Authentik niet antwoordt | #609 |
| 333 | Wat moet ik doen: Authentik antwoordt niet | #610 |
| 334 | Prometheus-alarmen break-glass en Authentik onbereikbaar | #611 |
| 335 | Accounts: openstaande tijdelijke wachtwoorden | #612 |
| 336 | Wat moet ik doen: tijdelijk wachtwoord verlopen | #613 |
| 337 | Weekrapport: accountwijzigingen | #614 |
| 338 | CLI: user list en user break-glass | #615 |
| 339 | Data: users met break_glass en tijdelijk wachtwoord | #616 |
| 340 | Grafana: break-glass-logins en accounts | #617 |
| 341 | Docs: rollen, en een test dat een kijker niets wijzigt | #618 |
| 342 | Deadlock bij uitrollen (vips en nodes) opgelost | #619 |
| 343 | API-gids ronde 27 en lijst ronde 28 | #620 |
| 344 | Docs: stappenplan SSO-migratie | #621 |
| 345 | Accounts: nog te koppelen | #622 |
| 346 | Notitie per account (migratie 00224) | #623 |
| 347 | Sessies van een ander account afmelden | #624 |
| 348 | Accounts: uitleg voor een kijker | #625 |
| 349 | CLI user create | #626 |
| 350 | Weekmelding: break-glass niet getest | #627 |
| 351 | Toepassen: duur van de vorige keer | #628 |
| 352 | Metric duur laatste Toepassen | #629 |
| 353 | Weekrapport: duur Toepassen | #630 |
| 354 | Data account_events | #632 |
| 355 | API-gids ronde 28 en lijst ronde 29 | #633 |
| 356 | Prometheus: vastgelopen MariaDB met alarmen | #634 |
| 357 | Wat moet ik doen: MariaDB-agent te oud voor zelfherstel | #635 |
| 358 | Herstel-paneel: laatste ingrepen van het zelfherstel | #636 |
| 359 | Wat moet ik doen: mariadb-upgrade mislukt | #637 |
| 360 | Data db_stuck | #638 |
| 361 | Weekrapport: vastgelopen MariaDB per cluster | #639 |
| 362 | Grafana: vastgelopen MariaDB | #640 |
| 363 | CLI db selfheal | #641 |
