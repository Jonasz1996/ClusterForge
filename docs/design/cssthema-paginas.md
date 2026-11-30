# Pagina's van de apps naar cssthema

Gevraagd op 2026-11-30. cssthema (github.com/Jonasz1996/cssthema) maakt de
CSS-thema's voor alle apps achter Nginx Proxy Manager en test ze in een
editor op een snapshot van de echte pagina. Tot nu kwam die snapshot van
`vastleggen.py` op Jonas' pc of van een handmatige upload. ClusterForge weet
welke app op welke node en poort draait; zijn agent haalt de pagina op en
ClusterForge levert hem aan cssthema, en houdt hem bij na elke update.

## Stroom

```mermaid
sequenceDiagram
    autonumber
    participant App as App op de node
    participant Agent as ClusterForge-agent
    participant CF as ClusterForge-server
    participant CT as cssthema
    loop elke 5 minuten (20 hosts, 4 tegelijk)
        CF->>CF: hosts aan de beurt? (nieuw, nieuwe versie of node, fout: wacht zo lang als ze al faalt, 30 min tot 6 u, anders 6 u)
        CF->>Agent: WebOpPage (poort, publieke Host, pad)
        Agent->>App: GET 127.0.0.1:poort, zonder Authentik
        App-->>Agent: HTML + gelinkte CSS, afbeeldingen, fonts
        Agent-->>CF: zip (≤ 640 kB) + sha256 van HTML en CSS
        alt zelfde sha en < 24 u geleden verstuurd
            CF->>CF: stand "ongewijzigd", niets versturen
        else veranderd
            CF->>CT: POST /api/v1/agent-snapshots (key snapshots:push)
            CT->>CT: vorige versie bewaren als <pagina>-vorige, snapshot bijwerken
            CT->>CT: drift-check van de hosts starten
            CT-->>CF: snapshot_id, unchanged
        end
    end
    Note over CF: 24 u fout → Aandacht nodig
    Note over CT: Services: label ClusterForge, "Wat veranderde"<br/>Editor: melding als de pagina na de publicatie veranderde
```

## Werking

1. Elke ronde van de publicatie (vijf minuten) bepaalt de server de hosts
   die aan de beurt zijn: een actieve proxy host met een dienst op een node
   (zoals op Publicatie), een agent met protocol 58 of hoger, en nog nooit
   gedaan, een andere versie van de app of een andere node, of zes uur na de
   vorige keer. Hoogstens 20 per ronde.
2. Hij vraagt de agent op die node om de pagina (`WebOpPage`): GET op
   `127.0.0.1:<poort>` met de publieke host als Host en SNI en
   `X-Forwarded-Proto: https`, zoals NPM hem doorgeeft, maar zonder
   Authentik ervoor. Doorverwijzingen op dezelfde host volgt hij (tot 5);
   een doorverwijzing naar een andere host (de login van Authentik bij een
   app met OIDC) stopt: die pagina is "overgeslagen".
3. De agent geeft een zip terug: `index.html` en de gelinkte stylesheets van
   dezelfde host op hun pad (`static/css/app.css`), met `@import` erbij,
   absolute `url(/…)` relatief gemaakt, en kleine afbeeldingen en fonts uit
   de CSS (96 kB per stuk, 60 stuks) zolang de zip onder 640 kB blijft. Plus
   een controlesom van de HTML en de CSS. Scripts blijven in de HTML; cssthema
   haalt ze weg.
4. Is de controlesom dezelfde als de vorige keer, dan stuurt ClusterForge
   niets (behalve één keer per dag). Anders gaat de zip naar
   `POST <cssthema>/api/v1/agent-snapshots` met `Authorization: Bearer ct_…`,
   de host, de app en versie (uit het image of de facts van de template-app),
   de node en het pad.
5. cssthema maakt of werkt de snapshot `start` van die host bij en toont hem
   op Services met het label ClusterForge.

## Instellen

Publicatie → **Pagina's naar cssthema**: aanzetten, adres
(`http://192.168.114.154`), de API-key uit cssthema (Beheer → API-keys,
alleen scope `snapshots:push`) en eventueel woorden in hosts die
niet mogen. De key staat versleuteld (`publish_cssthema`, aad
`publish:cssthema`). Per host staat de stand in `publish_cssthema_pages`:
verstuurd, ongewijzigd, overgeslagen of fout, met uitleg, en een knop
Opnieuw.

## Extra pagina's

Naast de startpagina kan elke host ook andere paden naar cssthema sturen,
zoals `/login` of `/settings` (veld "Extra pagina's per host", hoogstens vijf,
voor alle hosts samen). In cssthema heet de pagina naar het pad (`/login` →
`login`, `/admin/settings` → `admin-settings`), naast `start`. Een app die het
pad niet heeft (http 4xx) of terugstuurt naar de startpagina geeft
`overgeslagen`, geen fout. Een pad uit de lijst halen ruimt de rijen op bij de
volgende ronde. De stand staat per host en pagina (migratie 00186).

## Startpad, filter en Opnieuw

- **Startpad per host**: een app die niet op `/` staat (Plex op `/web`) krijgt
  een eigen startpad, als `plex.jbogaert.be=/web` (kolom `start_paths`,
  migratie 00189). In cssthema blijft het de pagina `start`.
- **Statusfilter**: boven de tabel Alle, Fout, Overgeslagen en Uit, met tellers.
- **Opnieuw** haalt alleen die ene pagina op (`POST /publish/cssthema/sync`
  met `host_ids` en `page`); **Nu ophalen** toont daarna hoeveel pagina's
  verstuurd, ongewijzigd, overgeslagen of fout zijn (`round` in het antwoord).
- **Extra pagina's voor één host**: `proxmox.jbogaert.be=/login` voegt een
  pagina toe voor alleen die host, bovenop de extra paden voor alle hosts
  (kolom `host_paths`, migratie 00191).
- **Tijden** in de tabel staan als "5 min geleden"; de exacte tijd staat in de
  tooltip.
- **Ongeldige regels** bij startpad en host-pagina's (geen `domein=pad`) staan in
  het rood onder het veld; Bewaren is uit tot ze verbeterd zijn.
- **Laatste ronde** en **Volgende ronde** boven de tabel: wanneer, hoe lang, de
  tellers (kolommen `last_round_*`, migratie 00192), en welke pagina's nu aan de
  beurt zijn of wanneer de eerste terugkomt (`next` in het antwoord).
- **⬇ CSV** downloadt de pagina's die het filter toont (puntkomma's, UTF-8 met
  BOM; een cel die met `=`, `+`, `-` of `@` begint krijgt een `'`).
- **Oude agents**: hosts waarvan de dienst alleen op nodes onder protocol 58
  draait, staan in een blauwe melding (`old_agents`), met de nodes om bij te
  werken.

## Key en drukte

- **Verbinding testen** kijkt ook of de key meer mag dan nodig: leest hij
  `GET /api/v1/services`, dan is het een brede key en staat er een melding
  (bij opslaan ook in de kolom `key_broad`, migratie 00190). Maak in cssthema
  een key met alleen `snapshots:push`.
- Weigert cssthema met 413 (pagina te groot) of 422 (ongeldige HTML), dan staat
  dat zo in de uitleg; 403 noemt de scope `snapshots:push`.
- **Gewoon http buiten het LAN**: een adres als `http://cssthema.jbogaert.be`
  stuurt de key onversleuteld; venster en Verbinding testen waarschuwen
  (`plain_public`). Een LAN-adres of https geeft geen melding.
- **Pauze**: antwoordt cssthema met 429 (met `Retry-After`), dan wacht de
  ronde tot die tijd voorbij is. Pagina's die daardoor niet gingen krijgen
  `uitgesteld`, geen fout.

## Aandacht nodig

Geeft een pagina een dag lang `fout` (kolom `failing_since`, migratie 00193; 00187 was al bezet),
dan staat in Aandacht nodig "N pagina's geraken al een dag niet in cssthema"
met de hosts. Weigert cssthema de key (http 401/403), dan is de melding rood:
dan komt niets meer door tot er een nieuwe key is. De link opent Publicatie
met het cssthema-venster open (`/publicatie?cssthema=1`).

Duurde de laatste ronde langer dan 10 minuten (en was die van het voorbije
etmaal), dan staat er een oranje melding "De laatste ronde naar cssthema
duurde N minuten": meestal een trage of hangende app of te veel extra paden.
Zoek in de paginatabel (zoekveld boven de tabel: host, pad, node, status of
foutmelding) welke pagina's het zijn.

Begint een pagina te falen, dan staat in de activiteit (en de tijdlijn van
What Broke) één event `publish.cssthema_failed`; lukt ze weer, dan
`publish.cssthema_recovered`.

## Problemen oplossen

Een pagina met `fout` komt opnieuw aan de beurt na zo lang als ze al faalt: minstens een half uur, hoogstens zes uur (een app die even plat lag komt snel terug, een die al dagen weg is niet elk half uur).

| Stand in het venster | Oorzaak | Oplossing |
| --- | --- | --- |
| `fout` · cssthema: http 401 | Key ingetrokken of verkeerd | In cssthema een nieuwe key met scope `snapshots:push`, hier plakken, **Verbinding testen** |
| `fout` · cssthema: http 403 | Scope ontbreekt, of de server staat niet in `TRUSTED_PROXIES` van cssthema | Scope nakijken; in cssthema `TRUSTED_PROXIES=192.168.0.0/16` |
| `fout` · te veel pagina's (429) | cssthema laat hoogstens 600 pagina's per 5 minuten per key toe | Wacht; de volgende poging komt vanzelf |
| `fout` · niet bereikbaar | Adres of firewall | `curl -s -o /dev/null -w '%{http_code}\n' http://192.168.114.154/api/v1/meta` vanaf deze server geeft `200` |
| `fout` · cssthema stuurt door naar … | NPM of cssthema stuurt door (bijvoorbeeld http naar https); ClusterForge volgt dat nooit met de key | Het genoemde adres invullen bij de koppeling, **Verbinding testen** |
| `fout` · agent op … | De agent haalde de pagina niet (dienst plat, verkeerde poort) | De dienst bij Publicatie en de node nakijken |
| `overgeslagen` · stuurt door naar … | Login op een andere host (Authentik) | Die pagina met `vastleggen.py` vastleggen |
| `overgeslagen` · deze app heeft geen /pad | Extra pagina bestaat niet bij die app | Niets; of het pad weghalen |
| `verstuurd` · alleen een lege shell | De app bouwt de pagina met JavaScript | Bruikbaar voor de CSS; voor een volle pagina `vastleggen.py` |
| Host staat niet in de tabel | Agent onder protocol 58, host uit, wildcard-domein of skipwoord | Nodes → Agents bijwerken; host aan; skipwoord weg |

Uitleg vanuit cssthema: `docs/ops/clusterforge-snapshots.md` in de cssthema-repo.

## Grenzen

- Single-page apps (Home Assistant, Portainer) geven alleen hun lege shell:
  de inhoud maakt JavaScript. Daarvoor blijft `vastleggen.py`.
- Stylesheets van een andere host (CDN) gaan niet mee; ze staan in de
  uitleg.
- Protocol 58; migratie 00185. Een oudere agent wordt overgeslagen tot hij
  bijgewerkt is.

## Geschiedenis

| Ronde | Wat | PR's |
| --- | --- | --- |
| 1 (30/11) | Agent haalt de pagina op (protocol 58), verbinding testen, lege SPA herkennen, opruimen, 4 tegelijk, extra pagina's, Aandacht nodig, contracttest, troubleshooting | #191, #219, #222, #224, #226, #228 |
| 2 (30/11) | Fout na 30 min opnieuw en 429, link naar cssthema, key_hint, host uitzetten, Mermaid-schema | #229, #230, #231, #233, #235 |
| 3 (30/11) | Resultaat van Nu ophalen, statusfilter, events bij falen en herstel, Opnieuw per pagina, startpad per host | #315, #318, #319, #322, #323 |
| 4 (30/11) | Brede key herkennen, 413/422-uitleg, keuze van de pagina's als pure functie met test, activiteitencatalogus compleet | #330, #331, #332, #333 |
| 5 (30/11) | Pauze bij 429, melding brede key, extra pagina's per host, relatieve tijden, deze docs | #339, #340, #342, #344 |
| 6 (1/12) | Tests voor paden, ongeldige regels tonen, laatste en volgende ronde, CSV | #349, #351, #354, #357, #358 |
| 7 (1/12) | Trager opnieuw bij blijvende fout, oude agents tonen, waarschuwing bij http, rondetest, deze docs | #362, #364, #365, #368 |
| 8 (1/12) | Zoekveld boven de paginatabel, melding bij een trage ronde, geen doorverwijzing volgen met de key, test voor cssHostDomain, deze docs | #379, #380, #381, #382 |

De cssthema-kant staat in de CHANGELOG van Jonasz1996/cssthema (Unreleased).
