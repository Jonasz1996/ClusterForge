# AI-assistent en AI-scan met het lokale model, de AI-API en Toegang tot Ollama

Gevraagd door Jonas op 7/12:

> "miss clusterforge bij wat ik moet doen een ai assistentie functie toevoegen
> waarbij een vraag aan men ai kan gevraagd worden over clusterforge en daarbij
> helpt of ai laten uitvoeren en ook een ai scan functie die alles van
> clusterforge uitleest en analyseert op impact en fix voorstelt die hij dan
> ook kan uitvoeren"

met als aanvulling: "clusterforge api zal daarvoor serieus moeten uitgebreid
worden, de 2 ai projecten nu zijn belangrijk, mag tijd voor genomen worden".

Drie delen, elk een plugin zoals de regel van 6/12 vraagt:

| Plugin | Standaard | Wat |
| --- | --- | --- |
| `ai` (AI-assistent en AI-scan) | **uit** | De assistent bij Wat moet ik doen, de AI-scan, de voorstellen met bevestiging, het auditlog en de AI-API `/api/ai/v1`. |
| `ollama-toegang` (Toegang tot Ollama) | aan | Firewallregels op de AI-machine: de Ollama-poort open voor de mediaclusters met de AI-assistent en voor ClusterForge zelf. Doet niets zolang de firewall van de AI-machine niet op beheerd staat. |
| template `media-platform` | (parameter `ai_assistent` aan) | Zet de plugin `assistent` van het mediaplatform aan en vult het adres van Ollama, het model en de pauzevensters in. |

Nummers: migratie **00239** (`ai_*`-tabellen en `ollama_access_settings`).
Geen nieuw agentprotocol, dus geen agentupdate.

## Wat vastligt

1. **Ollama op CT 151 wordt elders beheerd.** ClusterForge roept daar alleen
   `GET /api/version`, `GET /api/tags`, `GET /api/ps` en `POST /api/chat`
   aan. Nooit `/api/pull`, `/api/delete`, `/api/create`, `/api/copy`,
   `/api/push` of een aanroep die een ander model laadt, en het zet niets op
   die machine behalve eigen firewallregels (en die alleen als de firewall
   daar in ClusterForge op beheerd staat). Een test (`checkOnlyAllowed` in
   `internal/httpapi/ai_test.go`) faalt zodra er een andere aanroep bijkomt.
2. **Geen ander model inladen.** Staat het ingestelde model niet op de
   machine, of staat er een ander model in de GPU, dan wacht de vraag. De
   contextgrootte van een vraag is die van het geladen model (uit `/api/ps`),
   want met een andere `num_ctx` laadt Ollama hetzelfde model opnieuw.
3. **Niets gebeurt vanzelf.** De AI voert niets uit. Elke actie is een
   voorstel dat een beheerder apart bevestigt; bij hoog risico met wachtwoord
   of TOTP. Alles staat in het auditlog.
4. **ClusterForge hangt nooit af van de AI.** De kern roept `internal/aiops`
   nergens aan. Plugin uit: geen wachtrij, geen lus, de API geeft 404
   `plugin_off`, de menu's en de knop Vraag de AI verdwijnen. Ollama weg of
   traag: alleen de AI-pagina's zeggen het; een vraag wacht of mislukt
   netjes.
5. **Aanmelden blijft hetzelfde.** De lokale login blijft altijd werken; een
   AI-token is een gewoon API-token met eigen scopes en kan niet aanmelden.

## Het model en de GPU

De AI-machine is LokaleAI-1 (CT 151, 192.168.10.151), met Ollama op poort
11434 en `qwen3.5:9b` (zoals AI-verslag, `LLM_CTX` 12288). De 3060 Ti is per
uur verdeeld:

| Minuten | Van |
| --- | --- |
| :00-:15 | AI-verslag (hetzelfde model) |
| :20-:35 | upscaling |
| :45-:60 | pentest |

**Vensters van ClusterForge.** Standaard `00-20,35-45`: samen met AI-verslag
(het model staat dan al in de GPU), de vrije minuten erna en die tussen
upscaling en pentest. Nooit tijdens upscaling of pentest. Instelbaar bij AI-
assistent → Instellingen (`windows`; leeg of `altijd` = altijd).

**De poort (Check).** Voor elke vraag kijkt ClusterForge (hoogstens 5 s):
is het venster open, antwoordt Ollama (`/api/ps`), staat het model op de
machine (`/api/tags`, hoogstens elke 5 minuten gelezen), staat er geen ander
model in de GPU, en blijft het venster nog minstens 60 s open (`MinRun`).
Anders wacht de vraag, met de reden in woorden.

**Een vraag aan het model** (`/api/chat`): het ingestelde model, `stream`
uit, `think` uit, `format` = het JSON-schema van het antwoord,
`temperature` 0.2, `num_predict` per soort, `num_ctx` van het geladen model.
De time-out is de kleinste van de time-out per antwoord (standaard 300 s) en
de tijd tot het venster sluit. Sluit het venster, dan stopt het antwoord en
gaat de vraag terug in de wachtrij.

**keep_alive.** Nooit korter dan wat het model al had (een ander wil het
misschien langer; opnieuw inladen kost tijd). Met "vrijgeven aan het eind"
(standaard aan) en vensters tot het einde van het eigen venster (minstens
30 s), zodat upscaling en pentest de GPU op hun tijd vrij vinden. Zonder
vensters: wat het model had of de standaard van Ollama.

## De wachtrij

Vragen en scans staan in `ai_jobs` (`queued` → `running` → `done`, `failed`
of `canceled`). Eén tegelijk.

| Grens | Waarde |
| --- | --- |
| Samen wachtend | 20 (`MaxQueued`) |
| Hoe lang een vraag mag wachten | 120 min (instelbaar 1-1440) |
| Opnieuw na een gesloten venster of een tijdelijke fout (5xx, 429, netwerk) | hoogstens 3 keer (`MaxAttempts`) |
| Langste vraag | 4000 tekens |
| Hartslag van een lopende vraag | elke 20 s; zonder hartslag na 2 min terug in de wachtrij (een gestopte server) |

Een vraag die de server bij het stoppen onderbreekt, gaat terug in de
wachtrij; een geannuleerde blijft geannuleerd. Een time-out die niet door
het venster komt, is definitief (opnieuw zou weer even lang duren).

## De assistent

Bij Wat moet ik doen staat **Vraag de AI** (ook per regel), de pagina
**AI-assistent** is een gesprek (`ai_conversations`, `ai_messages`).

Het model werkt in rondes (hoogstens 4): in elke ronde kiest het tot 4
leestools, ClusterForge leest ze **met de rechten van wie vraagt** en geeft
de resultaten terug, tot het antwoordt. In de laatste ronde kan het niet
meer lezen. Een antwoord heeft hoogstens 5 voorgestelde acties. De 6 laatste
berichten van het gesprek gaan mee. Het antwoord is JSON volgens een schema
(`lezen`, `antwoord`, `acties`) in plaats van de tool-aanroepen van Ollama:
een klein model houdt zich daar beter aan, en een ronde kan meerdere tools
tegelijk vragen.

**Leestools**: die van de assistent (overzicht, cluster, node, tijdlijn, …;
dezelfde weergaven als de webinterface) en eigen: `aandacht`, `agents`,
`logs`, `versies`, `firewall`, `ai_voorstellen`. Logs alleen voor
beheerders (en met de scope `ai.logs` in de AI-API). Elke tool heeft 20 s.

**Wie.** Beheerders. Viewers alleen als een beheerder dat toelaat
(`viewer_access`), en dan zonder acties en zonder logs. Een gesprek is van
wie het begon.

## De AI-scan

Leest de hele toestand in delen (`Snapshot`: Wat moet ik doen, clusters,
nodes met een probleem, open incidenten, mislukte taken van 24 uur,
databases met een probleem, agents, fouten in de logs van het laatste uur,
firewall, wijzigingen in het logboek, versies en plugins, alle nodes), past
die in de context (`num_ctx` min het antwoord; delen die niet passen, staan
bij de scan) en vraagt het model in één keer om
bevindingen: ernst (kritiek, hoog, middel, laag), impact, oorzaak,
oplossing, en per bevinding hoogstens twee acties uit de lijst. Hoogstens 12
bevindingen en 12 voorstellen per scan. Een scan start alleen als iemand op
de knop drukt; er is geen automatische scan.

## Acties: voorstel, bevestiging, uitvoering

`internal/aiops/actions.go` heeft de vaste lijst van wat de AI kan
voorstellen. Wat er niet in staat, kan de AI niet voorstellen; een plugin
die uit staat, haalt zijn acties weg.

| Risico | Acties |
| --- | --- |
| laag | facts verversen, drift controleren, back-up controleren, schijfgebruik meten, firewallstand ophalen, kwetsbaarheden verversen, cronjobs/Zabbix/publicatie opnieuw lezen, regel van Wat moet ik doen wegzetten, notitie bij een incident, Zabbix-probleem bevestigen |
| middel | node in of uit onderhoud, VM/container starten, agents bijwerken, mislukte taak opnieuw, taak annuleren, Docker-container herstarten, CrowdSec toepassen, firewall toepassen, cronjob nu uitvoeren |
| hoog | node herstarten, database herstellen (Zelfherstel), pakketupdates installeren, failovertest starten, shellcommando (alleen als een beheerder "AI mag commando's voorstellen" aanzet) |

Een voorstel (`ai_actions`, status `pending`) is de knop die het zou
indrukken: methode, pad en body van de gewone API, met de titel, de reden en
het risico. Het vervalt na **24 uur** (`expired`).

**Bevestigen** (`POST /api/v1/ai/actions/{id}/execute`, alleen beheerders):

1. Hoog risico: wachtwoord of TOTP (`auth.Confirm`, net als andere gevoelige
   knoppen; een sessie via Authentik die net bevestigd is, mag door).
2. `ClaimAction` zet het voorstel atomair op `running`: twee keer drukken
   voert het één keer uit.
3. De aanroep gaat door **dezelfde router** als de webinterface (`runInner`),
   als die beheerder: rechten, plugins, prodclusters (slug overtikken),
   tweestapsverificatie bij Zabbix gelden zoals bij de knop. De velden die de
   knop zelf vraagt (`confirm`, `password`, `totp_code`) vult de
   webinterface bij het bevestigen.
4. Vraagt de knop nog een bevestiging (`needs_confirmation`, `totp_required`,
   …), dan gaat het voorstel terug naar `pending`.
5. Het resultaat (status, antwoord, de taak als die er is) komt bij het
   voorstel: `done` of `failed`.

Robuust: een panic in de aanroep geeft 500 "interne fout" en `failed`; een
voorstel dat langer dan 30 minuten op `running` staat (de server stopte
tijdens het uitvoeren), wordt `failed` met de vraag om na te kijken of het
toch gebeurde.

**Weigeren** kan met een reden. Uitvoeren, weigeren, voorstellen, de afloop
van een scan en het wijzigen van de instellingen komen ook in het logboek
(`ai.action_proposed`, `ai.action_executed`, `ai.action_failed`,
`ai.action_rejected`, `ai.scan_finished`, `ai.settings_updated`).

**Instellingen.** Een ander adres van Ollama, commando's toelaten of viewers
toelaten vraagt wachtwoord of TOTP (daar gaan de gegevens heen, of wordt de
AI machtiger).

## Het auditlog

`ai_audit` heeft elke vraag aan het model (model, `num_ctx`, tekens en
tokens in en uit, `done_reason`, duur, fout), elke leestool, elk voorstel,
elke bevestiging, weigering en uitvoering, en elke aanroep van de AI-API
(met het token en het IP). Pagina AI-assistent → Auditlog; via de API
`/api/v1/ai/audit` en, per token, `/api/ai/v1/audit`.

Bewaren: auditlog, voorstellen en scans 90 dagen, klare vragen 30 dagen,
gesprekken een jaar na het laatste bericht.

## De AI-API (`/api/ai/v1`)

Voor een AI buiten ClusterForge (AI-verslag, het pentestproject, een eigen
script): alles lezen en acties voorstellen, nooit zelf uitvoeren. Met een
API-token (Instellingen → API, kaart AI-API) met een of meer scopes:

| Scope | Mag |
| --- | --- |
| `ai.read` | de tools, de toestand en elke GET van de API lezen, zonder geheimen |
| `ai.logs` | ook de logs van de nodes |
| `ai.propose` | acties voorstellen; een beheerder bevestigt ze in ClusterForge |

Een token met een AI-scope geldt voor heel ClusterForge: tot clusters
beperken kan niet (die beperking kan de AI-API niet voor elke weergave
afdwingen), en de API weigert zo'n token.

| Methode | Pad | Scope | Wat |
| --- | --- | --- | --- |
| GET | `/api/ai/v1/` | elke | de index: endpoints, scopes van het token, regels |
| GET | `/api/ai/v1/tools` | elke | de tools die dit token mag, met hun JSON-schema; `?format=clusterforge` (standaard), `openai` (ook voor Ollama) of `anthropic` |
| POST | `/api/ai/v1/tools/{naam}` | per tool | een leestool geeft meteen het resultaat; een actie wordt een voorstel (202) |
| GET | `/api/ai/v1/state` | `ai.read` | de toestand zoals de scan hem leest; `?format=text&max=60000` geeft tekst; logs alleen met `ai.logs` |
| GET | `/api/ai/v1/read/{pad}` | `ai.read` | elke GET van `/api/v1/{pad}` als alleen-lezen gebruiker, zonder geheimen; `/read/openapi.yaml` is de beschrijving |
| GET | `/api/ai/v1/actions` | `ai.propose` | de voorstellen van dit token |
| GET | `/api/ai/v1/actions/{id}` | `ai.propose` | één voorstel, met het resultaat |
| DELETE | `/api/ai/v1/actions/{id}` | `ai.propose` | een wachtend voorstel intrekken |
| GET | `/api/ai/v1/audit` | elke | wat dit token deed |

**`/read` leest niet**: aanmelden, gebruikers, inschrijf- en API-tokens,
OIDC, exports en archieven van het logboek, downloads, de logins van de
publicatie, de assistenten zelf en de live stream; ook geen pad met een deel
als `console`, `download`, `key(s)`, `token(s)`, `password(s)`, `secret(s)`,
`kubeconfig` of `reveal`. Een pad met logs (`logs`, `log-sources`) vraagt
ook `ai.logs`. Velden met een geheim (wachtwoord, sleutel, token,
privésleutel, herstelcodes, …) laat elk JSON-antwoord weg. Een antwoord mag hoogstens 8 MiB
zijn en 30 s duren. JSON, `text/plain`, `text/csv` en `application/yaml`
gaan door; een bestand (zoals een PDF of een archief) geeft 415.

Een test (`TestAIActionRoutes`) bouwt elke actie van de lijst met alle
plugins aan en controleert dat het pad en de body bestaan in
`api/openapi.yaml` (de body tegen het schema, zonder onbekende velden) en dat
de router de aanroep aanneemt. Een hernoemd endpoint of veld breekt die test,
niet pas de bevestiging van Jonas.

## Het mediaplatform (deel A)

De plugin `assistent` van het mediaplatform bouwt het mediaproject;
ClusterForge rolt hem mee uit en regelt de toegang. Parameters van de
template `media-platform`:

| Parameter | Standaard | Wat |
| --- | --- | --- |
| `ai_assistent` | aan | de plugin aan of uit in het platform (uit: zijn instellingen blijven) |
| `ollama_url` | `http://192.168.10.151:11434` | Ollama op de AI-machine; ook voor de firewallregels |
| `ollama_model` | leeg | leeg = het model dat Ollama geladen heeft; ingevuld = alleen dat model |
| `ai_pauze` | `20-35,45-60` | minuten van elk uur waarin vragen wachten (upscaling, pentest) |

Ze komen in `/etc/clusterforge/platform-ai.env` (0600), los van
`platform.env`, zodat een wijziging het platform niet herstart. De stap
`platform-ctl.sh ai-koppel` (met `--check` als `unless`) zet in de database
van het platform in de instelling `plugins` onder `assistent`:
`installed: true`, `enabled: true` en `options` met `url`, `model` en
`pauzevensters`; andere sleutels blijven staan. Met `ai_assistent` uit zet
hij alleen `enabled` op false. Heeft de versie van het platform de plugin
nog niet, dan staat de instelling klaar tot een versie die hem heeft.
`platform-ctl.sh status` toont of Ollama vanaf de node bereikbaar is.

Aanbeveling aan het mediaproject: stuur bij elke vraag de `num_ctx` mee die
`/api/ps` voor het geladen model toont (`context_length`). Zonder of met een
andere waarde laadt Ollama het model opnieuw, en dat kost de andere
gebruikers van de GPU tijd.

## Toegang tot Ollama (`ollama-toegang`)

Wie mag naar de Ollama-poort:

- de platformnodes (rol `node`, niet de camera-node) van elk cluster met de
  template `media-platform` en `ai_assistent` aan, als `ollama_url` naar de
  AI-machine wijst;
- ClusterForge zelf (het adres van `CF_NATS_ADVERTISE` en de nodes van het
  cluster `CF_SELF_CLUSTER`), als de plugin `ai` aan staat en zijn adres van
  Ollama naar dezelfde machine wijst;
- extra bronnen (IP of netwerk, hoogstens 20) uit de instellingen.

De AI-machine is de node waarvan het IP (of de hostnaam, opgezocht) bij het
adres hoort. De regels zijn gewone `firewall_rules` op die node met het
commentaar `ollama-toegang: …`; andere regels raakt de plugin nooit. Twee
mediaclusters naar dezelfde machine en poort geven één set regels.

- **Alleen met beheerde firewall.** De regels gelden alleen als de firewall
  van de AI-machine in ClusterForge op beheerd staat. ClusterForge zet die
  stand niet zelf: de machine wordt elders beheerd. Staat ufw daar uit, dan
  is er niets nodig; staat ufw aan, dan toont Firewall → Ollama welke
  bronnen TCP 11434 nodig hebben (`ufw allow from <bron> to any port 11434
  proto tcp`). Op beheerd zetten kan, maar dan beheert ClusterForge alle
  regels van die machine.
- **Alleen de toegelaten bronnen** (standaard uit): dan gaat de poort dicht
  voor alle andere adressen. Uit, omdat de machine elders beheerd wordt en
  een andere gebruiker van Ollama niet plots dicht mag staan.
- **Router.** ClusterForge staat in VLAN 113, de AI-machine in VLAN 10. Op
  OPNsense moet tcp 11434 van ClusterForge (192.168.113.153) naar
  192.168.10.151 open; de mediaclusters hebben hetzelfde nodig als ze in een
  ander VLAN staan. Dat beheert Jonas zelf.

De lus loopt elke 2 minuten en na elke wijziging (`/ollama-access/sync`
meteen). Gaat de plugin uit, dan verdwijnen haar regels; de eigen regels en
de stand van de firewall blijven.

**Waarom rechtstreeks en niet via de agent op CT 151** (zoals AI-verslag in
fase 38): een antwoord duurt tot vijf minuten, wat niet in het verzoek-
antwoord van de agent past; rechtstreeks heeft geen agentupdate nodig en
werkt ook zonder agent op de AI-machine. De prijs is één regel op de router.

## Webinterface

| Pagina | Wat |
| --- | --- |
| AI-assistent (`/ai`) | gesprekken, de stand van de wachtrij en het venster, de voorstellen bij een antwoord |
| AI-assistent → Scan | scans starten, bevindingen en hun voorstellen |
| AI-assistent → Voorstellen | alle voorstellen, bevestigen (met wachtwoord bij hoog risico) of weigeren |
| AI-assistent → Auditlog | alles wat de AI las, vroeg, voorstelde en deed |
| AI-assistent → Instellingen | adres, model, context, vensters, time-outs, verbinding testen |
| Firewall → Ollama | wie mag, welke regels, wat ontbreekt |
| Instellingen → API | kaart AI-API, tokens met AI-scopes |
| Wat moet ik doen | knop Vraag de AI (alleen met de plugin aan) |

## Tests

- `internal/aiops/aiops_test.go`: vensters, adres, alleen de toegelaten
  paden van Ollama, de poort, keep_alive, de vraag aan het model, de
  toestand als tekst, de lijst met acties, argumenten, tool-schema's,
  opnieuw proberen, prompts.
- `internal/httpapi/ai_test.go` met een nep-Ollama die faalt bij elke andere
  aanroep dan de vier toegelaten: plugin uit, vraag → voorstel → bevestigen
  → uitgevoerd, hoog risico met wachtwoord, viewers, scan, AI-API (scopes,
  tools, toestand, `/read`, maskeren, 415), elke actie tegen de OpenAPI-
  beschrijving, mislukte en onderbroken uitvoering, panic, Toegang tot
  Ollama (plan, sync, idempotent, alleen toegelaten, twee clusters naar
  dezelfde machine, plugin uit ruimt op).
- `internal/templates/mediaplatform_test.go` (`TestMediaPlatformAI`):
  `platform-ai.env`, de stap `ai-koppel` en zijn `--check` tegen een
  nep-database, met en zonder de plugin in het platform, aan en uit.
