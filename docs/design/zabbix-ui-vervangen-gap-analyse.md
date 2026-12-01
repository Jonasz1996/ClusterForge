# Zabbix-UI vervangen: gap-analyse

Testronde 30/11, punt 7. Doel: ClusterForge wordt het dagelijkse
monitoringdashboard, zodat de Zabbix-webinterface alleen nog nodig is voor
configuratie (templates, items, triggers). Persona: **een helpdesker** die
's ochtends kijkt wat er mis is, een probleem oppakt, het doorgeeft of
afsluit, en niet weet hoe Zabbix vanbinnen werkt.

Dit document is de analyse vóór het bouwen. Er is nog niets van gebouwd.

## Wat ClusterForge al heeft (fase 33, M1–M6)

| Onderdeel | Waar | Wat |
|---|---|---|
| Overzicht | Zabbix → Overzicht | Stand van de API, HA-nodes, proxy's, open problemen per ernst, trend over 1u/24u/7d. |
| Problemen | Zabbix → Problemen | Open problemen met ernst, sinds, opdata, tags en hosts; filters op ernst, cluster, CF-nodes of andere hosts, onbevestigd, onderdrukt en vrije tekst (ook tags), allemaal in de URL. |
| Bevestigen | Knop bij een probleem | `event.acknowledge`: bevestigen, bericht, sluiten (als de trigger het toelaat), ernst wijzigen. Op prod met tweestap of wachtwoord. |
| Hosts | Zabbix → Hosts | Hosts met beschikbaarheid per interface, koppeling host ↔ node, problemen per host. |
| Items en grafieken | Node → Zabbix, eigen dashboards | Laatste waarden, historie (`history.get`) en trends (`trend.get`) per item. |
| Eigen dashboards | Zabbix → Dashboards | Panelen grafiek, stat, meter en problemen; per gebruiker te maken. |
| Logboek en tijdlijn | Logboek, Tijdlijn, What Broke | Problemen vanaf "gemiddeld" op een CF-node als event (begin en einde). |
| Onderhoud | Automatisch | Node in onderhoud in CF → onderhoud in Zabbix (met dataverzameling). |
| Wat moet ik doen | Overzicht | API weg, proxy weg, HA-probleem, onbevestigde problemen, nodes die Zabbix niet ziet. |

## Gaps

Prioriteit: **H** = nodig om de Zabbix-UI dagelijks niet meer te openen,
**M** = nuttig, **L** = later of nooit.

| # | Functie in Zabbix | ClusterForge nu | Gap | Voorstel | Prio |
|---|---|---|---|---|---|
| 1 | Problemen: filter op hostgroep | Filters op ernst, cluster, onbevestigd, onderdrukt, tekst | Hostgroepen van Zabbix (bv. "Netwerk", "Klanten") zijn geen filter | Hostgroep als filter (uit `host.get` met `selectHostGroups`); kleine stap | M |
| 2 | Probleemdetail: geschiedenis van bevestigingen, berichten, wie, wanneer | Alleen de knop bevestigen | Je ziet niet wat een collega al deed | Detailvenster: tijdlijn uit `event.get` met `selectAcknowledges`, plus de CF-events van die node rond het begin (What Broke) | **H** |
| 3 | Recente/opgeloste problemen (history van problemen) | Alleen open problemen | "Wat gebeurde er vannacht?" kan niet | Tab "Opgelost" met `event.get` (value 1/0) over 24u/7d, met duur | **H** |
| 4 | Escalatie / doorgeven | Geen | Geen manier om iets door te geven | Knop **Escaleren** bij een probleem: maakt een CF-incident (met link naar het Zabbix-event) en/of stuurt een melding naar een kanaal uit Meldingen; altijd met bevestiging | **H** |
| 5 | Meldingen bij problemen (media types, acties) | Meldingen kennen alleen CF-incidenten en mislukte taken | Zabbix-problemen pushen kan alleen via Zabbix zelf | Regel in Meldingen: Zabbix-problemen vanaf ernst X (prod), met stille uren; één melding per probleem, ook "opgelost" | **H** |
| 6 | Problemen → incident | Geen | Een ramp in Zabbix opent geen CF-incident | Detector: probleem "hoog"/"ramp" op een prod-node of VIP opent of verergert een incident (zelfde regels als nu voor clusters) | M |
| 7 | Latest data per host met zoeken | Per node, items en laatste waarden | Zoeken over alle hosts ontbreekt | Zoekveld over items van alle hosts (naam/key), met grafiek in één klik | M |
| 8 | Grafieken: meerdere items, vrij venster, vergelijken | Grafiekpaneel 1–6 items, vaste vensters | Vrij venster en zoomen ontbreken | Vrij van/tot en slepen om in te zoomen op grafieken; "zelfde venster vorige week" als tweede lijn | M |
| 9 | Kaarten (maps) | Kaart (CF-topologie) zonder Zabbix-status | Zabbix-problemen staan niet op de kaart | Kleur van node/cluster op Kaart volgens hoogste open Zabbix-ernst; Zabbix-maps zelf niet namaken | M |
| 10 | SLA / services | Geen | Beschikbaarheid per dienst per maand ontbreekt | Eerst lezen: `sla.getsli` als er SLA's in Zabbix staan; anders beschikbaarheid uit de clusterstatus van CF (die er al is) per maand in Rapporten | M |
| 11 | Triggeroverzicht (welke triggers bestaan, welke staan uit) | Geen | Alleen voor beheer | Alleen lezen: triggers per host met status aan/uit en laatste wijziging; aanpassen blijft in Zabbix | L |
| 12 | Onderhoud plannen voor willekeurige hosts | Alleen gekoppeld aan CF-onderhoud | Een helpdesker kan geen gepland onderhoud zetten | Knop "Onderhoud plannen" (van/tot, hosts), met bevestiging; alleen onderhouden die CF maakte kan CF weghalen | L |
| 13 | Rapporten (top triggers, beschikbaarheid) | Geen | Top van lastige triggers ontbreekt | Rapport "meest voorkomende problemen 30 dagen" uit `event.get` | L |
| 14 | Configuratie (templates, items, discovery) | Geen | Bewust | Blijft in Zabbix; CF linkt er per host naartoe | — |

## Wat het voor de helpdesker oplevert

Na H2–H5 is de ochtendronde volledig in ClusterForge:

1. Overzicht: rode balk (dienst plat) en Wat moet ik doen.
2. Zabbix → Problemen met filter "onbevestigd" (bestaat al).
3. Probleem openen: wat collega's al deden en wat CF vlak ervoor veranderde.
4. Bevestigen met een bericht, of **Escaleren** naar een incident of melding.
5. Tab Opgelost: wat er 's nachts gebeurde en hoe lang het duurde.

De Zabbix-webinterface is dan alleen nog nodig voor configuratie.

## Bouwvolgorde (voorstel)

Elke stap een eigen PR, zonder migratie tenzij vermeld.

1. **Probleemdetail met geschiedenis** (gap 2), hergebruikt What Broke.
2. **Opgeloste problemen** (gap 3).
3. **Meldingen voor Zabbix-problemen** (gap 5): uitbreiding van Meldingen, kolom in notify_settings (migratie).
4. **Escaleren** (gap 4): incident maken of melding sturen, met bevestiging.
5. Daarna M-punten in deze volgorde: 6, 9, 1, 7, 8, 10.

## Grenzen

- ClusterForge schrijft naar Zabbix alleen bevestigingen en zijn eigen
  onderhouden; het verandert geen triggers, items of templates.
- Alles wat schrijft, vraagt bevestiging; op prod met tweestap of
  wachtwoord, zoals bevestigen nu al doet.
- Zabbix blijft de bron: ClusterForge bewaart geen eigen kopie van de
  historie, alleen de begin- en eindevents in het logboek.
