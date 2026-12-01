# Backlog

Eigen backlog van ClusterForge (opdracht van Jonas, 30/11): punten worden van
boven naar onder afgewerkt, elk als eigen PR met groene CI, gestapeld op de
vorige. Een afgewerkt punt krijgt het PR-nummer en gaat naar "Klaar". Is de
lijst leeg, dan komt er een nieuwe.

Prioriteit: **H** hoog, **M** middel, **L** laag.

## Open

| # | Punt | Soort | Prio | Waarom |
|---|---|---|---|---|
| 1 | Draaiboek per systeem: herstelstappen als knoppen (elk met bevestiging) naast de bestaande tekst uit #176 | feature | H | Idee van Jonas (30/11): van lezen naar doen zonder naar een andere pagina te gaan. |
| 2 | Wekelijks rapport: uptime, updates, back-ups en schijven van de voorbije week op één afdrukbare pagina (naast "Deze week" uit #175 en de maandrapporten) | feature | H | Idee van Jonas (30/11). |
| 3 | Update-venster voor CT's: in een venster automatisch bijwerken met een Proxmox-snapshot vooraf en terugdraaien als de controle na de update faalt; snapshots worden nooit vanzelf verwijderd, opruimen gaat via een knop | feature | H | Idee van Jonas (30/11); het bestaande venster werkt alleen per cluster en zonder snapshot. |
| 4 | Capaciteitsplanning: trend per node en per schijf/opslag, waarschuwen wanneer die binnen X weken vol zit (X instelbaar) | feature | H | Idee van Jonas (30/11). |
| 5 | Zabbix: probleemdetail met geschiedenis (bevestigingen, berichten, wie en wanneer) en wat ClusterForge vlak ervoor veranderde | feature | H | Gap 2 uit de Zabbix-gap-analyse: een helpdesker ziet niet wat een collega al deed. |
| 6 | Zabbix: tab Opgelost (problemen van de laatste 24 u / 7 d met duur) | feature | H | Gap 3: "wat gebeurde er vannacht?" kan nu niet zonder de Zabbix-UI. |
| 7 | Zabbix: meldingen voor Zabbix-problemen vanaf een ernst (prod), één per probleem plus "opgelost" | feature | H | Gap 5: pushen kan nu alleen via Zabbix zelf. |
| 8 | Zabbix: knop Escaleren (CF-incident maken of melding sturen, met bevestiging) | feature | H | Gap 4: geen manier om iets door te geven. |
| 9 | Wat moet ik doen sneller: het overzicht doet bij elke vraag tientallen query's; korte cache (15 s) en de traagste delen meten | performance | M | De lijst groeit met elke nieuwe regel (sloten, slijtage, overlap, spelmodus …). |
| 10 | Uitloggen ook bij Authentik (RP-initiated logout via end_session_endpoint) | SSO | M | Nu blijft de Authentik-sessie open na uitloggen in ClusterForge. |
| 11 | SMART en SSD-slijtage ook voor gewone nodes (agent leest smartctl, niet alleen Proxmox-hosts) | feature | M | Punt 15 dekt alleen Proxmox-hosts; databaseservers en Docker-hosts hebben ook SSD's. |
| 12 | Draaiboek: hoofdstukken voor spelmodus, slot vrijgeven, slijtage, back-up spreiden, vastzittende processen en Dienst plat | docs | M | Nieuwe functies van de testronde staan nog niet in het draaiboek. |
| 13 | Login beschermen: blokkeren na herhaalde mislukte pogingen per gebruiker en per IP, zichtbaar in het logboek | security | M | Controleren wat er is en aanvullen. |
| 14 | Tests: einde-tot-einde van de rode balk (Dienst plat) en meldingen met een nep-ntfy | tests | M | De belangrijkste alarmketen heeft nu alleen unit-tests per stuk. |
| 15 | Overzicht per cluster: tijdlijn "wat veranderde er" (deploys, toepassen, failover, onderhoud) naast de status | UX | L | Vergelijkbare tools (Proxmox Datacenter Manager, Portainer) tonen recente activiteit per object. |
| 16 | Openbare API-sleutels (cfi_) met scope en vervaldatum beheren vanuit Instellingen, met laatst gebruikt | integratie | L | Andere projecten (aiverslag, pentest) gebruiken de API; sleutels draaien moet eenvoudig. |

## Klaar

| # | Punt | PR |
|---|---|---|
