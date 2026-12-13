# Meldingen

Alles staat onder **Instellingen → Meldingen**. Deze pagina legt uit wat een melding geeft, waar ze naartoe gaat en hoe ClusterForge voorkomt dat de belangrijke verdrinken in de ruis.

## Kanalen

Een kanaal is ntfy, Discord, Slack of een eigen webhook (hoogstens 10). Per kanaal kies je:

| Instelling | Keuzes | Betekenis |
| --- | --- | --- |
| Wat | alles, vanaf waarschuwing, alleen kritiek | Welk niveau naar dit kanaal gaat. "Werkt weer" gaat altijd naar elk kanaal. |
| Overzichten | volgt Wat, altijd, nooit | Dagoverzicht en weekmelding. |
| Herinneringen | volgt Wat, altijd, nooit | Herinneringen aan rode regels van Wat moet ik doen. |
| Stille uren | volgen, niet volgen | Een kanaal dat ze niet volgt (bv. Discord), krijgt ook 's nachts alles. |

**Test** stuurt een proefbericht; de status per kanaal (laatste aflevering, fouten na elkaar) staat bij het kanaal.

## Wat een melding geeft

- **Incidenten** vanaf een ernst (kritiek, hoog of alles), met of zonder "opgelost", en labclusters alleen als je dat aanzet.
- **Mislukte taken en acties** (bijwerken, agentupdate, dump, GitOps, onderhoud).
- **Dienst plat** (kritiek) en weer werkend.
- **Zabbix-problemen** op ClusterForge-nodes vanaf een ernst; een probleem dat iemand escaleert, komt altijd.
- **Vastgelopen MariaDB** (altijd): elke ingreep van ClusterForge (query afgebroken, MariaDB herstart) en het alarm als het niet meer ingrijpt (kritiek).
- **Certificaten** die binnen een week verlopen, elke ochtend om 9 uur.
- **Herinnering** als een rode regel van Wat moet ik doen een aantal uur openstaat, eenmaal of elke 24 uur.
- **Dagoverzicht** om 8 uur en **weekmelding** op maandag om 8 uur (standaard uit). Met **nu sturen** krijg je ze meteen.

## Tegen de ruis

In deze volgorde:

1. **Kritiek gaat altijd eerst en altijd door**: niet gebundeld, niet gedempt, niet tegengehouden door de grens of de stille uren.
2. **Stille uren**: wat niet kritiek is, gaat dan alleen naar kanalen die de stille uren niet volgen.
3. **Gedempt**: een gedempte soort, titel of cluster komt niet.
4. **Herhaling**: dezelfde melding (soort en titel) die het laatste uur al vertrok, gaat niet opnieuw.
5. **Bundelen**: komen er in één ronde meer dan 3 meldingen voor een kanaal, dan krijgt het er één bericht met de lijst ("5 meldingen"), met een link naar Wat moet ik doen. Uit te zetten.
6. **Grens**: hoogstens 30 berichten per uur; wat erboven gaat, wordt tegengehouden.

Wat er met elke melding gebeurde, staat 30 dagen in het meldingenlogboek.

## Ruis en dempen

Onder **Ruis** zie je over 24 uur, 7 of 30 dagen hoeveel meldingen los gingen, gebundeld of tegengehouden werden, per soort, met de luidste titels en wanneer die het laatst kwamen. Een link **logboek** opent de gebeurtenissen van die soort; **CSV** bewaart het overzicht per soort en per titel.

Dempen kan voor 24 uur, 7 dagen of voor altijd, altijd met bevestiging en een regel in het logboek:

| Wat | Hoe | Voorbeeld |
| --- | --- | --- |
| Een soort | **Dempen…** bij de soort | Alle "VIP wisselt van eigenaar". |
| Eén titel | **alleen deze dempen…** in de uitklaplijst | Alleen "Mislukt: back-up vm-x". |
| Een cluster | kies het cluster, **Cluster dempen…** | Een labcluster tijdens onderhoud. |

Dienst plat en een geëscaleerd Zabbix-probleem kun je niet dempen. Wat gedempt is, staat onder **Gedempt** (tot en sinds wanneer), bovenaan de pagina van een gedempt cluster, en onderaan het dag- en weekoverzicht. Is iets 30 dagen voor altijd gedempt, dan komt het terug in Wat moet ik doen.

Wat moet ik doen meldt ook een soort die meer dan 50 keer per dag kwam: los de oorzaak op of demp ze.

## Van buiten

- **Prometheus** (`/metrics`): kanaalstatus, uitkomsten van 24 uur, wat gedempt is en tot wanneer. Voorbeeldalarmen in Instellingen → API, groep Meldingen. Zie [Prometheus koppelen](prometheus.md).
- **Power BI en Grafana** (`/api/v1/data`): `notify_daily`, `notify_titles`, `notify_channels` en `muted`. Zie [Power BI](powerbi.md) en [Grafana](grafana.md).

## Eigen ntfy-server op de Postfix-relay

Sinds template **postfix-relay 1.1.0** kan de Postfix-relay ook een ntfy-server
draaien (plugin **ntfy**, Instellingen → Plugins).

1. Open het relaycluster → **Parameters wijzigen**, kies versie **1.1.0** en zet
   **ntfy-server erbij** aan (optioneel: publieke URL, gebruiker, topic). Kies
   **Toepassen**. ntfy luistert op poort 80 van het VIP; het VIP volgt alleen
   Postfix, dus een haperende ntfy neemt de mail nooit mee.
2. Op de clusterpagina verschijnt de kaart **ntfy** met server, gebruiker en
   topic. Het wachtwoord toon je bij de parameters.
3. **Meldingen van ClusterForge hierheen** zet elk bestaand ntfy-kanaal (of een
   nieuw kanaal) op `http://VIP/<topic>` met een eigen token dat alleen mag
   sturen, en stuurt meteen een testmelding.

Gebruikers en het token staan op elke node hetzelfde. De bewaarde berichten
(voor een gsm die even offline was) houdt elke node zelf bij: na een failover
komen nieuwe berichten meteen, oudere van de vorige node niet.

### Een eigen ntfy-gebruiker per app

Bij de parameter **Apps met een eigen ntfy-gebruiker** (`ntfy_apps`, standaard
clusterforge, media, vaultx, homepage, cssthema, aiverslag, pentest, zabbix)
krijgt elke app gebruiker `app-<naam>` met een eigen token. Die mag alleen
sturen op de topics `<naam>` en `<naam>-*`.

- Apps van ClusterForge (vaultx, homepage, cssthema, media-platform,
  clusterforge, zabbix) krijgen om het kwartier `NTFY_URL`, `NTFY_TOKEN` en
  `NTFY_TOPIC` in `/etc/clusterforge/ntfy.env` (0600). Hun systemd-units lezen het
  via een drop-in `cf-ntfy.conf`; de app ziet het bij haar volgende start. De knop
  **Nu naar de apps van ClusterForge sturen** op de kaart ntfy doet het meteen.
- Voor een app buiten ClusterForge toont **Token tonen…** op de kaart ntfy het
  token (na je code of wachtwoord; het komt in het logboek).

Bij **Apps die alle app-topics mogen lezen** (`ntfy_readers`, standaard media)
krijgt elke lezer gebruiker `read-<naam>` met een eigen token dat het topic van
ClusterForge en `<app>`/`<app>-*` van elke app uit `ntfy_apps` alleen mag lezen.
Het token is afgeleid van het ntfy-geheim, dus op elke node gelijk (ook na een
failover). Een app van ClusterForge die lezer is krijgt het als
`NTFY_READ_TOKEN` in `/etc/clusterforge/ntfy.env` (media: het Meldingscentrum);
**Token tonen…** onder Lezers op de kaart ntfy toont het.

Het wachtwoord van de ntfy-beheerder (`ntfy_user`, standaard beheer) toont
**Wachtwoord tonen…** op de kaart ntfy, ook na je code of wachtwoord en met een
regel in het logboek (`ntfy.password_revealed`).

### Gebruikers en tokens gelijk op elke node (lus ntfysync)

Wat ClusterForge zelf zet (de beheerder, `clusterforge`, `app-<naam>`,
`read-<naam>`) is op elke node gelijk. Wat je met de hand maakt (in de webapp
van ntfy of met `ntfy token add`) komt alleen in de `user.db` van die ene node.
Om de 5 minuten (en bij **Opnieuw meten**) leest ClusterForge de `user.db` van
elke relay-node en zet de handgemaakte gebruikers, tokens en rechten op elke
node; daarna herstart `cf-ntfy` daar. Wat bij de vorige ronde overal stond en nu
op de VIP-node weg is, verdwijnt overal. Wijkt wat ClusterForge zet af terwijl
`ntfy.conf` gelijk is, dan herstart `cf-ntfy` op die node (hoogstens één keer
per uur); bij een andere `ntfy.conf` vraagt de melding om **Toepassen**. Elke
node toont op de kaart een hash van zijn gebruikers en tokens; verschillen
geven `ntfy.auth_drift` (prio 4, Wat moet ik doen) en `ntfy.auth_ok` zodra ze
weer gelijk zijn. Tokens staan nooit in het logboek of een melding: alleen de
gebruiker en de laatste 4 tekens. Voor elke wijziging blijft een kopie
`user.db.cf-voor-sync` naast de `user.db`.

## Centrale meldingen (plugin centrale-meldingen)

Plan van 8/12: één centraal meldingsysteem (ntfy op de Postfix-relay) waarop
je meteen ziet of er ergens een brandje is. Standaard uit; aanzetten bij
Instellingen → Plugins, instellen bij Instellingen → Centrale meldingen.
Ontwerp en afspraken voor de apps: [design/centrale-meldingen.md](design/centrale-meldingen.md).

- **Kanaal per app.** Elke inframelding gaat naar het topic van de app waar
  ze over gaat (media plat → `media`). De app volgt uit de template van het
  cluster; per cluster kun je een eigen kanaal kiezen. Wat bij geen app hoort
  (Proxmox-hosts, databaseclusters, Zabbix-hosts zonder node) gaat naar het
  kanaal voor de rest. Alleen ntfy-kanalen naar de relay wisselen van topic;
  Discord, Telegram ... krijgen alles zoals voorheen.
- **Probleem-ID.** Elke melding is een probleem met een vaste ID (`cf-…`),
  als ntfy-sequence-ID (ntfy 2.16+). Komt het terug terwijl het open staat,
  dan telt ClusterForge het; na 6 uur één bijgewerkte melding met dezelfde ID.
  Opgelost gaat met dezelfde ID en vervangt de melding op de gsm. Een alarm
  zonder eigen "voorbij" telt als voorbij na 6 uur stilte; met de hand sluiten
  kan op de pagina.
- **Prioriteiten** 5 dienst plat/dataverlies, 4 degraded/back-up mislukt,
  3 waarschuwing, 2 info en Opgelost, 1 gelukt/ruis. Alleen 5 komt tijdens de
  stille uren door.
- **Vangnet.** Prioriteit 5 op het kanaal van de meldingen-app (media), ntfy
  zelf plat, of een melding van 4+ die ntfy weigert: ook mail via de relay (eerst
  het VIP, dan elke node op poort 25, zonder login; de server van
  ClusterForge moet in `mynetworks` van de relay staan). ClusterForge
  controleert elke minuut `/v1/health` van ntfy; na drie fouten is het een
  probleem van prioriteit 5.
- **Zabbix.** Zie het ontwerp: alleen wat ClusterForge niet ziet.
