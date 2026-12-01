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

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 29 | Login-blokkade met de hand opheffen: knop bij de regel in Wat moet ik doen, met bevestiging en in het logboek | security | H | Nu de blokkades in de database staan, heft een herstart ze niet meer op; een echte gebruiker die zich vergiste, moet anders een kwartier wachten. |
| 30 | HAProxy-backends bewaken: servers in DOWN, MAINT of L7TOUT uit de stats-socket (alleen lezen) in Wat moet ik doen | monitoring | H | Op de databaseclusters stond node3 op L7TOUT zonder dat iemand het zag. |
| 31 | Doorsturen naar syslog bewaken: fout langer dan 10 minuten of meer dan 1000 regels achter in Wat moet ik doen | monitoring | M | Een SIEM die niets meer krijgt, merk je anders pas bij een onderzoek. |
| 32 | Authentik-outpost die zich niet meldt ook als melding (kritiek, met Werkt weer), niet alleen in Wat moet ik doen | meldingen | M | Inloggen via die outpost werkt dan niet; dat mag niet tot de volgende keer kijken wachten. |
| 33 | Weekrapport: capaciteit (schijven en geheugen vol binnen de drempel) en nieuwe beveiligingsbevindingen van de week erbij | rapport | M | Het rapport is om door te sturen; nu mist het wat er op komst is. |
| 34 | Capaciteit: CPU per Proxmox-host (vCPU's van de gasten tegenover de cores, en de trend van de belasting) | capaciteit | M | Na schijf en geheugen het derde dat een host vol laat lopen. |
| 35 | CI sneller: de tests van httpapi in twee of drie delen (shards) naast elkaar | devex | M | Die suite duurt 10 minuten en houdt elke PR op. |
| 36 | Wat moet ik doen: per regel sinds wanneer ze openstaat | UX | M | Wat al dagen openstaat, verdient een andere aanpak dan wat net binnenkwam. |
| 37 | Meldingen: knop "Nu sturen" voor het dagoverzicht en de weekmelding (met bevestiging), om te zien hoe ze eruitzien | UX | L | Nu zie je ze pas de volgende ochtend of maandag. |
| 38 | Ongebruikte API-tokens en importsleutels (90 dagen niet gebruikt) in Wat moet ik doen, met intrekken | security | L | Een vergeten sleutel is een open deur. |
| 39 | Draaiboek: hoofdstukken Authentik-outpost dood, syslog loopt achter en HAProxy-backend down | docs | L | Bij elke nieuwe melding hoort wat je dan doet. |
| 40 | Logboek: export ook als CSV (naast NDJSON), voor een rekenblad | UX | L | Om een maand aan iemand door te sturen die geen jq gebruikt. |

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
