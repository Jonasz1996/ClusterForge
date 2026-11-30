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

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 41 | Databases: Patroni-replica die achterloopt of ontbreekt en Galera-node die niet Synced is als eigen regel in Wat moet ik doen | bewaking | H | Het databasecluster .191-.193 is de basis van alles; nu zie je het alleen als "cluster degraded" |
| 42 | Keepalived: een VIP die vaak wisselt (flapping) in Wat moet ik doen en als melding | bewaking | H | Een VIP die heen en weer springt, breekt verbindingen zonder dat het cluster plat ligt |
| 43 | Capaciteit: PBS-datastores (vol binnen X weken) | feature | M | Back-ups stoppen als de datastore vol zit |
| 44 | Wat moet ik doen sneller: onderdelen tegelijk laden | performance | M | De traagste onderdelen staan nu achter elkaar |
| 45 | /metrics van ClusterForge zelf (Prometheus-formaat, met token) | integratie | M | Zabbix of VictoriaMetrics kan ClusterForge zelf bewaken |
| 46 | API-tokens: limiet per token (verzoeken per minuut) | security | M | Een uitgelekt token kan nu onbeperkt vragen |
| 47 | Weekrapport: vergelijking met de week ervoor | UX | M | Beter of slechter dan vorige week zie je nu niet |
| 48 | Wat moet ik doen: zoekveld en groeperen per soort | UX | L | Bij veel regels zoek je lang |
| 49 | Dagoverzicht: de langst openstaande regels met "sinds" | UX | L | Wat blijft hangen, valt op |
| 50 | Meldingen: herinnering voor een rode regel die langer dan X uur openstaat | feature | M | Eén melding wordt makkelijk vergeten |
| 51 | Tests: elke route uit openapi.yaml heeft een handler en wordt in een test aangeroepen | tests | L | Een vergeten route valt nu pas in de webinterface op |
| 52 | Authentik: rol bij elke login opnieuw uit de groepen halen | SSO | M | Wie uit de admingroep gaat, blijft nu admin |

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
