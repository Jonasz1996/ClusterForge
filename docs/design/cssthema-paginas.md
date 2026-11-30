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
        CF->>CF: hosts aan de beurt? (nieuw, nieuwe versie of node, fout > 30 min, anders 6 u)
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

## Aandacht nodig

Geeft een pagina een dag lang `fout` (kolom `failing_since`, migratie 00187),
dan staat in Aandacht nodig "N pagina's geraken al een dag niet in cssthema"
met de hosts. Weigert cssthema de key (http 401/403), dan is de melding rood:
dan komt niets meer door tot er een nieuwe key is. De link opent Publicatie
met het cssthema-venster open (`/publicatie?cssthema=1`).

## Problemen oplossen

Een pagina met `fout` komt na een half uur opnieuw aan de beurt (anders elke zes uur).

| Stand in het venster | Oorzaak | Oplossing |
| --- | --- | --- |
| `fout` · cssthema: http 401 | Key ingetrokken of verkeerd | In cssthema een nieuwe key met scope `snapshots:push`, hier plakken, **Verbinding testen** |
| `fout` · cssthema: http 403 | Scope ontbreekt, of de server staat niet in `TRUSTED_PROXIES` van cssthema | Scope nakijken; in cssthema `TRUSTED_PROXIES=192.168.0.0/16` |
| `fout` · te veel pagina's (429) | cssthema laat hoogstens 600 pagina's per 5 minuten per key toe | Wacht; de volgende poging komt vanzelf |
| `fout` · niet bereikbaar | Adres of firewall | `curl -s -o /dev/null -w '%{http_code}\n' http://192.168.114.154/api/v1/meta` vanaf deze server geeft `200` |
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
