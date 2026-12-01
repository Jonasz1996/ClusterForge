# Backlog

Eigen backlog van ClusterForge (opdracht van Jonas, 30/11): punten worden van
boven naar onder afgewerkt, elk als eigen PR met groene CI, gestapeld op de
vorige. Een afgewerkt punt krijgt het PR-nummer en gaat naar "Klaar". Is de
lijst leeg, dan komt er een nieuwe.

Prioriteit: **H** hoog, **M** middel, **L** laag.

Ronde 2 (30/11 avond): punten 1 tot 16 zijn klaar (#216 tot #241); 17 tot 28
zijn de nieuwe lijst.

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 17 | Wat moet ik doen: een regel tijdelijk wegzetten (1 dag of 1 week), met bevestiging en een reden; komt vanzelf terug en staat in het logboek | UX | H | Een bekend probleem (bv. een SSD die al besteld is) verdringt nu de rest. |
| 18 | Meldingen per kanaal: kiezen welke regels naar welk kanaal gaan (gsm alleen kritiek, Discord alles) | feature | H | Nu krijgt elk kanaal alles; dat maakt de gsm luid of Discord leeg. |
| 19 | Dagelijkse samenvatting om 8 u als melding: wat plat lag, mislukte taken, de top 5 van Wat moet ik doen | feature | M | Eén blik per dag in plaats van losse meldingen. |
| 20 | Flaky test TestGitOpsApply (timeout in de volle suite) stabiel maken | tests | M | Faalde één keer bij de volle run op 30/11 en slaagde daarna; CI mag niet willekeurig rood worden. |
| 21 | Cache van Wat moet ik doen ook leegmaken na afgelopen taken en statuswissels van agents, niet alleen na schrijfacties via de API | performance | M | Na een taak die vanzelf klaar is, kan de lijst tot 15 s achterlopen. |
| 22 | HAProxy-statspagina zonder login opsporen (scan en pentestimport) als bevinding met oplossing | security | M | Op de databaseclusters staat stats op *:7000 zonder login. |
| 23 | Capaciteitsplanning ook voor geheugen per Proxmox-host (trend uit VictoriaMetrics) | feature | M | Nu alleen schijven; geheugen loopt op een volle host eerder vol. |
| 24 | Authentik bewaken: outposts en certificaten die verlopen, via de Authentik-API, in Wat moet ik doen | SSO | M | Authentik is de voordeur; een verlopen certificaat of een dode outpost merk je nu pas bij het inloggen. |
| 25 | Login-blokkades in de database, zodat een herstart of de tweede server van een HA-paar ze kent | security | L | Nu in het geheugen van één server. |
| 26 | Weekrapport afdrukbaar (print-opmaak, één A4 per onderdeel) en maandag 8 u als melding met link | UX | L | Om het rapport te bewaren of door te sturen. |
| 27 | Logboek doorsturen naar syslog (RFC 5424, TCP/TLS) voor een SIEM | integratie | L | Vergelijkbare tools sturen hun audit naar een centrale log. |
| 28 | API-handleiding in de app: import (cfi_) en dashboard (cfa_) met voorbeelden per taal | docs | L | Het pentestproject en aiverslag gebruiken de API; nu staat het verspreid in de UI. |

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
