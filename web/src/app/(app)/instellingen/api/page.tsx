"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "@/components/Toast";
import { Button, Card, PageHeader, Select } from "@/components/ui";
import { copyText } from "@/lib/clipboard";
import {
  downloadPromAlerts,
  promAlertGroup,
  promAlertGroups,
  promAlerts,
  promAlertsYAML,
} from "@/lib/promAlerts";

// Backlog 28: de API-handleiding in de app. Het pentestproject en aiverslag
// gebruiken de import-API (cfi_) en de dashboard-API (cfa_); de uitleg
// stond verspreid over Scans en Instellingen. Hier staat alles op één
// plek, met voorbeelden per taal en het adres van deze ClusterForge.

type Lang = "curl" | "python" | "powershell" | "go";
const langs: { id: Lang; label: string }[] = [
  { id: "curl", label: "curl" },
  { id: "python", label: "Python" },
  { id: "powershell", label: "PowerShell" },
  { id: "go", label: "Go" },
];

type Example = Record<Lang, string>;

function examples(origin: string) {
  const imp = `${origin}/api/import/v1`;
  const dash = `${origin}/api/dashboard/v1`;
  const importNmap: Example = {
    curl: `curl -fsS -H "Authorization: Bearer $CF_IMPORT_KEY" \\
  -F file=@02_tcp.xml -F file=@03_udp.xml \\
  "${imp}/nmap?name=pentest-$(date +%F)"`,
    python: `import os, requests

key = os.environ["CF_IMPORT_KEY"]  # cfi_…
files = [("file", open(f, "rb")) for f in ["02_tcp.xml", "03_udp.xml"]]
r = requests.post("${imp}/nmap", params={"name": "pentest"},
                  headers={"Authorization": f"Bearer {key}"}, files=files, timeout=120)
r.raise_for_status()
run = r.json()
print(run["run_id"], run["findings"], "bevindingen")`,
    powershell: `$key = $env:CF_IMPORT_KEY  # cfi_…
$form = @{ file = Get-Item .\\02_tcp.xml }
$run = Invoke-RestMethod -Method Post -Uri "${imp}/nmap?name=pentest" \`
  -Headers @{ Authorization = "Bearer $key" } -Form $form
$run.run_id`,
    go: `body, _ := os.ReadFile("02_tcp.xml")
req, _ := http.NewRequest("POST", "${imp}/nmap?file=02_tcp.xml", bytes.NewReader(body))
req.Header.Set("Authorization", "Bearer "+os.Getenv("CF_IMPORT_KEY"))
req.Header.Set("Content-Type", "application/xml")
res, err := http.DefaultClient.Do(req)
if err != nil {
	log.Fatal(err)
}
defer res.Body.Close()
var run struct {
	RunID    string \`json:"run_id"\`
	Findings int    \`json:"findings"\`
}
_ = json.NewDecoder(res.Body).Decode(&run)`,
  };
  const importRun: Example = {
    curl: `curl -fsS -H "Authorization: Bearer $CF_IMPORT_KEY" "${imp}/runs/$RUN_ID"`,
    python: `r = requests.get(f"${imp}/runs/{run_id}", headers={"Authorization": f"Bearer {key}"}, timeout=30)
st = r.json()
print(st["status"], [f["title"] for f in st["fixed"]])`,
    powershell: `Invoke-RestMethod -Uri "${imp}/runs/$($run.run_id)" -Headers @{ Authorization = "Bearer $key" }`,
    go: `req, _ := http.NewRequest("GET", "${imp}/runs/"+runID, nil)
req.Header.Set("Authorization", "Bearer "+os.Getenv("CF_IMPORT_KEY"))`,
  };
  const dashboard: Example = {
    curl: `curl -fsS -H "Authorization: Bearer $CF_API_TOKEN" "${dash}/clusters"`,
    python: `import os, requests

token = os.environ["CF_API_TOKEN"]  # cfa_…
r = requests.get("${dash}/clusters", headers={"Authorization": f"Bearer {token}"}, timeout=15)
for c in r.json():
    print(c["name"], c["status"], c.get("vip_owner"))`,
    powershell: `$token = $env:CF_API_TOKEN  # cfa_…
Invoke-RestMethod -Uri "${dash}/clusters" -Headers @{ Authorization = "Bearer $token" } |
  Format-Table name, status, vip_owner`,
    go: `req, _ := http.NewRequest("GET", "${dash}/clusters", nil)
req.Header.Set("Authorization", "Bearer "+os.Getenv("CF_API_TOKEN"))
res, err := http.DefaultClient.Do(req)
if err != nil {
	log.Fatal(err)
}
defer res.Body.Close()
var clusters []map[string]any
_ = json.NewDecoder(res.Body).Decode(&clusters)`,
  };
  const ai = `${origin}/api/ai/v1`;
  const aiApi: Example = {
    curl: `# De tools in het formaat van je model (openai, ollama, anthropic of clusterforge)
curl -fsS -H "Authorization: Bearer $CF_AI_TOKEN" "${ai}/tools?format=ollama"
# Een leestool: wat moet ik doen
curl -fsS -X POST -H "Authorization: Bearer $CF_AI_TOKEN" -H "Content-Type: application/json" \\
  -d '{}' "${ai}/tools/aandacht"
# Een actie voorstellen (scope ai.propose); een beheerder bevestigt ze in ClusterForge
curl -fsS -X POST -H "Authorization: Bearer $CF_AI_TOKEN" -H "Content-Type: application/json" \\
  -d '{"cluster":"media","reden":"drift na de update"}' "${ai}/tools/drift_controleren"`,
    python: `import os, requests

h = {"Authorization": f"Bearer {os.environ['CF_AI_TOKEN']}"}  # cfa_… met ai.read
tools = requests.get("${ai}/tools", params={"format": "ollama"}, headers=h, timeout=15).json()
# Geef tools["tools"] aan je model; voer elke tool-call zo uit:
r = requests.post("${ai}/tools/aandacht", json={}, headers=h, timeout=60)
print(r.json()["result"])
# De hele toestand als tekst voor de context:
print(requests.get("${ai}/state", params={"format": "text", "max": 60000}, headers=h, timeout=60).text[:500])`,
    powershell: `$h = @{ Authorization = "Bearer $env:CF_AI_TOKEN" }  # cfa_… met ai.read
Invoke-RestMethod -Uri "${ai}/tools?format=openai" -Headers $h
Invoke-RestMethod -Method Post -Uri "${ai}/tools/aandacht" -Headers $h -ContentType "application/json" -Body "{}"`,
    go: `req, _ := http.NewRequest("POST", "${ai}/tools/aandacht", strings.NewReader("{}"))
req.Header.Set("Authorization", "Bearer "+os.Getenv("CF_AI_TOKEN"))
req.Header.Set("Content-Type", "application/json")
res, err := http.DefaultClient.Do(req)
if err != nil {
	log.Fatal(err)
}
defer res.Body.Close()
var out struct {
	Tool   string          \`json:"tool"\`
	Result json.RawMessage \`json:"result"\`
}
_ = json.NewDecoder(res.Body).Decode(&out)`,
  };
  return { importNmap, importRun, dashboard, aiApi };
}

// dataSetGuide zijn de tabellen van /api/v1/data (Jonas 1/12, punt 1). Een
// Go-test kijkt na dat elke tabel hier staat.
const dataSetGuide: [string, string][] = [
  ["clusters", "elk cluster met zijn toestand nu."],
  ["nodes", "elke node met cluster, adres, agent en toestand nu."],
  [
    "uptime_daily",
    "per cluster en per dag: hoe lang plat en verminderd, en het uptimepercentage.",
  ],
  [
    "incidents",
    "elk incident dat in de periode begon, met duur, wat geraakt was en de notitie over de oorzaak.",
  ],
  ["jobs_daily", "taken per dag, soort en uitkomst, met de gemiddelde duur."],
  ["events_daily", "regels in het logboek per dag en soort."],
  [
    "notify_daily",
    "meldingen per dag, soort en uitkomst (los, gebundeld, tegengehouden).",
  ],
  [
    "jobs",
    "elke taak met uitkomst, cluster, node en duur: zo vind je de traagste.",
  ],
  [
    "logins_daily",
    "logins per dag en gebruiker: gelukt of mislukt, met de manier of de reden.",
  ],
  [
    "account_events",
    "elke wijziging en login van een account, met wie het deed en hoe.",
  ],
  [
    "db_stuck",
    "elke keer dat een MariaDB vastzat: hoe lang, en wat ClusterForge deed.",
  ],
  [
    "notify_channels",
    "afleveringen per dag en kanaal: gelukt, mislukt en tests.",
  ],
  [
    "certificates",
    "elk certificaat met waar het staat, vervaldatum en dagen nog geldig.",
  ],
  ["vips", "elke VIP met eigenaar nu, sinds wanneer en wissels in 24 uur."],
  [
    "updates",
    "openstaande updates per node, waarvan beveiliging, en of een herstart nodig is.",
  ],
  [
    "findings",
    "open en aanvaarde beveiligingsbevindingen met ernst en dagen open.",
  ],
  [
    "attention_daily",
    "Wat moet ik doen per dag en kleur: het hoogste en het laatste aantal regels.",
  ],
  [
    "rollouts",
    "Elke Toepassen: cluster, versie, revisie, wie, uitkomst, nodes, snapshots, duur en bij een mislukte de node waar ze stopte.",
  ],
  [
    "users",
    "Elk account: rol, 2FA, aan Authentik gekoppeld, uitgeschakeld, laatste login, logins in 30 dagen, break-glass en een openstaand tijdelijk wachtwoord; geen geheimen.",
  ],
  [
    "update_snapshots",
    "Elke snapshot die ClusterForge nam vóór een update of Toepassen: node, gast, taak, genomen, teruggezet en verwijderd.",
  ],
  [
    "agents",
    "elke agent met versie, laatst gezien en of hij bijgewerkt moet worden.",
  ],
  [
    "muted",
    "wat nu gedempt is (soort, titel of cluster), sinds en tot wanneer.",
  ],
  [
    "notify_titles",
    "meldingen per dag en titel: welke VM of taak het meeste lawaai maakt.",
  ],
  [
    "attention",
    "Wat moet ik doen nu: elke regel met kleur, aantal en sinds wanneer.",
  ],
  [
    "capacity",
    "per schijf, datastore en host de bezetting, de groei per week en de dagen tot vol.",
  ],
  [
    "capacity_daily",
    "per dag de bezetting van elke schijf, datastore en host.",
  ],
  ["backups", "per bewaakte VM de nieuwste back-up en of die vers is."],
  [
    "backups_daily",
    "back-ups per dag en VM met aantal, grootte en mislukte verificaties.",
  ],
  [
    "tests",
    "back-upcontroles, failovertests, rampoefeningen en herstelrepetities met hun uitkomst.",
  ],
  [
    "zabbix_problems",
    "Zabbix-problemen op ClusterForge-nodes, met duur en tags.",
  ],
  [
    "flows_hourly",
    "verkeer door de OPNsense-firewalls per uur: van, naar, poort, doorgelaten of geblokkeerd, met de namen van nodes, VIP's en netten.",
  ],
];

function powerQuery(origin: string) {
  return `let
    Bron = Json.Document(Web.Contents("${origin || "http://192.168.113.153:8080"}/api/v1/data/uptime_daily",
        [Query = [from = "2026-01-01"], Headers = [Authorization = "Bearer cfa_..."]])),
    Tabel = Table.FromRecords(Bron)
in
    Tabel`;
}

function Code({ ex, lang }: { ex: Example; lang: Lang }) {
  const text = ex[lang];
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
        {text}
      </pre>
      <button
        type="button"
        className="absolute right-2 top-2 rounded bg-slate-700 px-2 py-0.5 text-xs text-slate-100 hover:bg-slate-600 print:hidden"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(text)
            .then(() => toast("Gekopieerd."));
        }}
      >
        Kopiëren
      </button>
    </div>
  );
}

function Endpoints({ rows }: { rows: [string, string, string][] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-slate-500">
        <tr>
          <th className="py-1 pr-3 font-medium">Methode</th>
          <th className="py-1 pr-3 font-medium">Pad</th>
          <th className="py-1 font-medium">Wat</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map(([m, p, w]) => (
          <tr key={m + p}>
            <td className="py-1 pr-3 font-mono text-xs">{m}</td>
            <td className="py-1 pr-3 font-mono text-xs">{p}</td>
            <td className="py-1">{w}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ApiGuidePage() {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  // Backlog 231: alarmen per groep; leeg is alles.
  const [alertGroup, setAlertGroup] = useState("");
  const shownAlerts = alertGroup
    ? promAlerts.filter((a) => promAlertGroup(a) === alertGroup)
    : promAlerts;
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved =
        typeof window === "undefined"
          ? null
          : window.localStorage.getItem("cf-api-lang");
      if (saved && langs.some((l) => l.id === saved)) return saved as Lang;
    } catch {
      /* geen opslag: standaard curl */
    }
    return "curl";
  });
  const pick = (l: Lang) => {
    setLang(l);
    try {
      window.localStorage.setItem("cf-api-lang", l);
    } catch {
      /* niet bewaren */
    }
  };
  const ex = examples(origin);
  const linkClass = "text-brand-600 hover:underline dark:text-sky-300";
  return (
    <div className="space-y-6">
      <PageHeader
        title="API-handleiding"
        description="API's voor andere systemen: de import-API (sleutel cfi_) om scanrapporten en bevindingen in te lezen, de dashboard-API (token cfa_) om de stand alleen te lezen, metrics voor een scraper, en de AI-API voor een AI-programma. Elke sleutel doet maar één ding en is apart in te trekken."
      />
      <div
        className="flex flex-wrap items-center gap-2 text-sm print:hidden"
        role="tablist"
        aria-label="Taal van de voorbeelden"
      >
        <span className="text-slate-500">Voorbeelden in</span>
        {langs.map((l) => (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={lang === l.id}
            onClick={() => pick(l.id)}
            className={`rounded px-2.5 py-1 ${lang === l.id ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"}`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <Card title="Beschrijving (OpenAPI)">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          De volledige beschrijving van alle aanvragen en antwoorden van deze
          versie staat in{" "}
          <a
            href="/api/v1/openapi.yaml"
            target="_blank"
            rel="noreferrer"
            className="text-brand-600 hover:underline dark:text-sky-300"
          >
            openapi.yaml
          </a>{" "}
          (
          <a
            href="/api/v1/openapi.yaml?download=1"
            className="text-brand-600 hover:underline dark:text-sky-300"
          >
            downloaden
          </a>
          ). Een generator zoals openapi-generator of oapi-codegen maakt daar
          een client van.
        </p>
      </Card>

      <Card title="Aanmelden">
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>
            Elke aanvraag stuurt de sleutel als{" "}
            <code className="font-mono text-xs">Authorization: Bearer …</code>{" "}
            (of als <code className="font-mono text-xs">X-API-Key: …</code>).
            Bewaar de sleutel in een omgevingsvariabele of een geheimenkluis,
            niet in de code.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Importsleutel (cfi_…)</strong>: maken, vernieuwen en
              intrekken bij{" "}
              <Link href="/kwetsbaarheden/scans" className={linkClass}>
                Kwetsbaarheden → Scans
              </Link>
              , onder Automatisch importeren. Met een vervaldatum; 14 dagen
              vooraf staat ze in Wat moet ik doen.
            </li>
            <li>
              <strong>API-token (cfa_…)</strong>: bij{" "}
              <Link href="/instellingen#dashboard-api" className={linkClass}>
                Instellingen → Dashboard-API
              </Link>
              . Alleen lezen (GET). Een token met scope{" "}
              <code className="font-mono text-xs">dashboard</code> leest de
              dashboard-API, een met scope{" "}
              <code className="font-mono text-xs">pentest</code> de
              pentest-inventaris, een met scope{" "}
              <code className="font-mono text-xs">metrics</code> alleen de
              metrics (zie onderaan).
            </li>
          </ul>
          <p>
            Antwoorden zijn JSON. Een fout heeft de vorm{" "}
            <code className="font-mono text-xs">{`{"code": "…", "message": "…"}`}</code>{" "}
            met 400 (fout in de aanvraag), 401 (sleutel ontbreekt, onbekend,
            ingetrokken of verlopen), 403 (scope ontbreekt) of 429 (te veel
            aanvragen).
          </p>
          <p>
            <strong>Remmen.</strong> Elk API-token mag 60 aanvragen meteen en
            daarna twee per seconde; daarboven komt 429 met{" "}
            <code className="font-mono text-xs">Retry-After: 30</code> (wacht
            zoveel seconden). Een token met de ruime rem mag 300 meteen en 10
            per seconde. Dat geldt per token: een ander token heeft er geen last
            van. Een importsleutel (cfi_) mag 30 aanvragen meteen en daarna één
            per seconde, of met de ruime rem ook 300 en 10 per seconde. Foute
            sleutels remmen het IP-adres, net als foute logins.
          </p>
        </div>
      </Card>

      <Card title="Toezicht op sleutels">
        <div className="space-y-3 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Wat ClusterForge over elke sleutel bijhoudt, en waar je het ziet.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Gebruik.</strong> Aanvragen per API-token per dag staan in
              het weekrapport (kaart API-tokens en de CSV), en sinds de start
              van de server in{" "}
              <code className="font-mono text-xs">
                clusterforge_api_token_requests_total
              </code>
              .
            </li>
            <li>
              <strong>Nieuwe adressen.</strong> Komt een API-token van een adres
              waarvandaan het nog niet kwam, dan staat dat in het logboek. De
              laatste adressen staan bij het token onder API-tokens; na een
              verhuis kun je ze daar wissen.
            </li>
            <li>
              <strong>Geremd.</strong> Wordt een sleutel in 6 van de laatste 24
              uur geremd, dan komt er een oranje regel in Wat moet ik doen. Laat
              het minder vaak vragen of geef de ruime rem.
            </li>
            <li>
              <strong>Verloopt.</strong> Wat binnen een week verloopt, staat in
              het dagoverzicht; wat binnen twee weken verloopt of net verliep,
              in Wat moet ik doen.
            </li>
            <li>
              <strong>Wijzigen zonder nieuw geheim.</strong> Naam, clusters,
              scope en rem van een API-token, en naam en rem van een
              importsleutel, wijzig je zonder dat het geheim verandert:{" "}
              <code className="font-mono text-xs">
                PATCH /api/v1/api-tokens/&#123;id&#125;
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                PATCH /api/v1/security/import-tokens/&#123;id&#125;
              </code>
              .
            </li>
          </ul>
        </div>
      </Card>

      <Card title="Import-API (cfi_)">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Voor het pentestsysteem: nmap-rapporten (-oX) en eigen bevindingen
            inlezen. ClusterForge legt ze naast wat het weet en maakt er
            bevindingen van bij de juiste node. Elke import staat in het logboek
            en onder Scans → Uitvoeringen.
          </p>
          <Endpoints
            rows={[
              [
                "POST",
                "/api/import/v1/nmap",
                "Eén tot 20 XML-bestanden (multipart, veld file) of ruwe XML in de body; ?name= geeft de uitvoering een naam. Hoogstens 64 MB.",
              ],
              [
                "POST",
                "/api/import/v1/findings",
                "Eigen bevindingen als JSON: {cf_node_id, findings: [{id, host, port, proto, severity, title, cve, status}]}.",
              ],
              [
                "GET",
                "/api/import/v1/runs",
                "De laatste uitvoeringen, als {runs: […]}.",
              ],
              [
                "GET",
                "/api/import/v1/runs/{id}",
                "Eén uitvoering: status, bevindingen en welke ervan intussen opgelost zijn (fixed: host, port, title, cve).",
              ],
              [
                "GET",
                "/api/import/v1/nodes",
                "De nodes met hun adressen en pentest-instellingen (alleen lezen).",
              ],
            ]}
          />
          <div>
            <h3 className="mb-1 font-medium">nmap-rapport sturen</h3>
            <Code ex={ex.importNmap} lang={lang} />
            <p className="mt-1 text-xs text-slate-500">
              Antwoord 201:{" "}
              <code className="font-mono">{`{"run_id": "…", "hosts_up": 12, "open_ports": 48, "findings": 3, "url": "/kwetsbaarheden/scans?…"}`}</code>
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium">Uitvoering opvragen</h3>
            <Code ex={ex.importRun} lang={lang} />
          </div>
        </div>
      </Card>

      <Card title="Dashboard-API (cfa_)">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Alleen lezen, voor een eigen dashboard (homepage, Grafana, een
            script). De velden zijn plat, zodat de customapi-tegel van homepage
            ze rechtstreeks toont. Antwoorden worden 15 seconden bewaard.
          </p>
          <Endpoints
            rows={[
              [
                "GET",
                "/api/dashboard/v1/",
                "Overzicht: clusters per status, nodes online, open incidenten, updates en CrowdSec, met de clusters erbij.",
              ],
              [
                "GET",
                "/api/dashboard/v1/clusters",
                "Elk cluster: status, health score, nodes online, VIP-eigenaar, database, incidenten, updates.",
              ],
              ["GET", "/api/dashboard/v1/clusters/{slug}", "Eén cluster."],
              [
                "GET",
                "/api/dashboard/v1/nodes",
                "Elke node met status en cluster.",
              ],
              [
                "GET",
                "/api/dashboard/v1/soc",
                "CrowdSec en beveiliging in cijfers.",
              ],
              [
                "GET",
                "/api/dashboard/v1/zabbix",
                "Open Zabbix-problemen per ernst.",
              ],
              [
                "GET",
                "/api/dashboard/v1/opnsense",
                "Stand van de OPNsense-firewalls.",
              ],
              ["GET", "/api/dashboard/v1/aiverslag", "Stand van aiverslag."],
              [
                "GET",
                "/api/dashboard/v2/apps",
                "Versie 2 voor homepage: tegels per app, met /apps/{app} en /homepage/layout (ETag).",
              ],
              [
                "GET",
                "/api/v1/pentest/nodes",
                "Pentest-inventaris; alleen met een token met scope pentest.",
              ],
            ]}
          />
          <div>
            <h3 className="mb-1 font-medium">Clusters lezen</h3>
            <Code ex={ex.dashboard} lang={lang} />
          </div>
        </div>
      </Card>

      <div id="ai" className="scroll-mt-20">
        <Card title="AI-API (cfa_ met ai-scopes)">
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300">
              Voor een AI-programma, zoals een eigen agent met Ollama (plugin
              AI). Een token met <code>ai.read</code> leest alles wat een viewer
              ziet, zonder geheimen; <code>ai.logs</code> geeft er de logs bij;
              met <code>ai.propose</code> stelt het acties voor. Een voorstel
              doet niets tot een beheerder het bevestigt in{" "}
              <Link href="/ai/acties" className={linkClass}>
                AI-assistent → Voorstellen
              </Link>
              , met dezelfde controles als de gewone knop. Elke aanroep komt in
              het{" "}
              <Link href="/ai/auditlog" className={linkClass}>
                auditlog van de AI
              </Link>
              . Een AI-token geldt voor alle clusters; maak het bij Instellingen
              → API-tokens (Waarvoor: AI-API). Staat de plugin uit, dan
              antwoordt alles 404.
            </p>
            <Endpoints
              rows={[
                ["GET", "/api/ai/v1/", "Wat dit token mag, de scopes, de endpoints en de regels."],
                [
                  "GET",
                  "/api/ai/v1/tools?format=openai",
                  "Het tool-schema: elke leestool en elke actie met een JSON-schema van de invoer. Formaten: openai, ollama, anthropic, clusterforge.",
                ],
                [
                  "POST",
                  "/api/ai/v1/tools/{naam}",
                  "Een tool uitvoeren: een leestool antwoordt meteen; een actie wordt een voorstel (202).",
                ],
                [
                  "GET",
                  "/api/ai/v1/state?format=text",
                  "De hele toestand (clusters, agents, alarmen, versies, met ai.logs ook logs) als tekst of JSON, ingekort tot max tekens.",
                ],
                [
                  "GET",
                  "/api/ai/v1/read/{pad}",
                  "Elke GET van /api/v1 als viewer, zonder geheimen (bv. /api/ai/v1/read/clusters). Aanmelden, gebruikers, tokens en consoles niet.",
                ],
                ["GET", "/api/ai/v1/actions", "De voorstellen van dit token en hun uitkomst; DELETE …/actions/{id} trekt een wachtend voorstel in."],
                ["GET", "/api/ai/v1/audit", "Het auditlog van dit token."],
              ]}
            />
            <div>
              <h3 className="mb-1 font-medium">Tools ophalen en uitvoeren</h3>
              <Code ex={ex.aiApi} lang={lang} />
            </div>
          </div>
        </Card>
      </div>

      <Card title="Gezondheid">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Zonder aanmelden, voor een healthcheck van Docker, HAProxy of je
            monitoring. Het antwoord zegt per onderdeel ok, unreachable of off
            (niet ingesteld). Alleen een onbereikbare database geeft HTTP 503;
            zonder VictoriaMetrics of NATS werkt de webinterface nog, dus dan
            blijft het 200 met status degraded.
          </p>
          <Endpoints
            rows={[
              [
                "GET",
                "/api/v1/health",
                "status (ok of degraded), version, database, metrics (VictoriaMetrics) en nats (de agents).",
              ],
            ]}
          />
        </div>
      </Card>

      <Card title="Echtheid van het logboek">
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>
            Elke regel van het logboek krijgt na een halve minuut een zegel: een
            sha256 van de regel, gekoppeld aan het zegel ervoor. Wie een regel
            achteraf wijzigt of verwijdert, ook rechtstreeks in de database,
            breekt die keten. De server kijkt de keten elke dag na; Logboek →
            Echtheid kijkt meteen na en toont de kop van de keten.
          </p>
          <p>
            De kop staat elke week in de weekmelding en in het weekrapport.
            Bewaar die: wie later alle zegels herrekent, krijgt een andere kop.
            Een scraper leest de stand als{" "}
            <code className="font-mono text-xs">
              clusterforge_audit_chain_ok
            </code>
            .
          </p>
          <Endpoints
            rows={[
              [
                "GET",
                "/api/v1/audit/integrity",
                "De laatste controle (beheerder, met sessie).",
              ],
              [
                "POST",
                "/api/v1/audit/integrity",
                "Zegelt wat klaar is en kijkt nu na.",
              ],
            ]}
          />
        </div>
      </Card>

      <Card title="Meldingen en ruis">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Met een sessie, zoals de webinterface ze gebruikt. Dempen kan alleen
            een beheerder; kritieke meldingen komen altijd door. Hoe bundelen,
            dempen en stille uren samenwerken, staat in docs/meldingen.md in de
            repo.
          </p>
          <Endpoints
            rows={[
              [
                "GET",
                "/api/v1/notify/noise?days=1|7|30",
                "Wat de meldingen deden: uitkomsten, de luidste soorten met hun luidste titels, en wat gedempt is (tot en sinds wanneer).",
              ],
              [
                "POST",
                "/api/v1/notify/mute",
                'Dempen of weer aanzetten: {"event", "mute", "hours"} met event een soort (job.failed), soort|titel of cluster:<id>; hours 0 (voor altijd), 24 of 168.',
              ],
            ]}
          />
        </div>
      </Card>

      <Card title="Data (Power BI, Excel)">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            Waar /metrics de stand van nu geeft, geeft /data de geschiedenis als
            tabellen: één rij per cluster, dag, incident, taak of stroom door de
            firewall. Met hetzelfde token als voor Prometheus (scope{" "}
            <code className="font-mono text-xs">metrics</code>, alle clusters).
            Standaard de laatste 30 dagen; kies zelf met{" "}
            <code className="font-mono text-xs">from</code> en{" "}
            <code className="font-mono text-xs">to</code> (2026-11-01 of een RFC
            3339-tijd), hoogstens 400 dagen en 50.000 rijen per aanvraag. Tijden
            staan in UTC. Grafana leest dezelfde tabellen met de Infinity-plugin
            (docs/grafana.md in de repo, met een klaar dashboard in
            docs/grafana-dashboard.json); of een rapport nog ververst, zie je in
            /metrics aan{" "}
            <code className="font-mono text-xs">
              clusterforge_data_last_read_timestamp_seconds
            </code>
            .
          </p>
          <Endpoints
            rows={[
              ["GET", "/api/v1/data", "De tabellen met hun kolommen."],
              [
                "GET",
                "/api/v1/data/{tabel}",
                "Eén tabel als JSON (een lijst rijen); ?format=csv voor CSV met komma's, ?columns=a,b voor alleen die kolommen.",
              ],
            ]}
          />
          <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            {dataSetGuide.map(([name, what]) => (
              <li key={name}>
                <code className="font-mono text-xs">{name}</code>: {what}
              </li>
            ))}
          </ul>
          <div>
            <h3 className="mb-1 font-medium">In Power BI</h3>
            <p className="mb-2 text-slate-600 dark:text-slate-300">
              Gegevens ophalen → Lege query → Geavanceerde editor, en plak dit
              (vervang het token). Herhaal per tabel.
            </p>
            <Code
              ex={{
                curl: powerQuery(origin),
                python: "",
                powershell: "",
                go: "",
              }}
              lang="curl"
            />
          </div>
        </div>
      </Card>

      <Card title="Metrics (Prometheus)">
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 dark:text-slate-300">
            De stand van ClusterForge in het tekstformaat van Prometheus, voor
            VictoriaMetrics, Prometheus of Zabbix. Alleen met een API-token met
            scope <code className="font-mono text-xs">metrics</code> dat voor
            alle clusters geldt; een ander token krijgt 403. Bij het maken van
            zo&apos;n token toont ClusterForge een scrape-job om te kopiëren.
          </p>
          <Endpoints
            rows={[
              [
                "GET",
                "/api/v1/metrics",
                "Alle metrics hieronder, als text/plain; version=0.0.4.",
              ],
            ]}
          />
          <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            <li>
              <code className="font-mono text-xs">
                clusterforge_cluster_down{"{cluster}"}
              </code>{" "}
              0 of 1, en{" "}
              <code className="font-mono text-xs">
                clusterforge_cluster_status{"{cluster,env,status}"}
              </code>
              .
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_audit_chain_ok
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_audit_unsealed
              </code>
              : de hashketen over het logboek (1 = klopt) en hoeveel regels al
              vijf minuten op een zegel wachten. Daarnaast{" "}
              <code className="font-mono text-xs">
                clusterforge_audit_chain_problems
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_audit_chain_checked_timestamp_seconds
              </code>{" "}
              van de laatste controle.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_node_up{"{node,cluster,lifecycle,status}"}
              </code>
              : 1 als de node werkt, 0 als hij plat ligt (nodes zonder agent
              ontbreken).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_nodes{"{status,lifecycle}"}
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_clusters{"{status}"}
              </code>
              : aantallen.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_http_request_duration_seconds
                {"{route,method,code}"}
              </code>
              : histogram van de API-aanvragen per route, sinds de start van de
              server.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_api_token_rate_limited_total{"{token,kind}"}
              </code>
              : hoe vaak een API-token (kind api) of importsleutel (kind import)
              geremd werd sinds de start van de server.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_api_token_requests_total{"{token}"}
              </code>
              : aanvragen per API-token sinds de start van de server.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_channel_ok{"{channel,kind}"}
              </code>
              ,{" "}
              <code className="font-mono text-xs">
                clusterforge_notify_channel_failures{"{channel,kind}"}
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_notify_channel_last_timestamp_seconds
              </code>
              : per meldingskanaal of de laatste aflevering lukte, hoeveel keer
              na elkaar het mislukte en wanneer.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_incidents_open{"{severity}"}
              </code>
              : open incidenten per ernst (low, high, critical), zonder
              failovertests.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_jobs{"{status}"}
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_jobs_finished_24h{"{status}"}
              </code>
              : taken die wachten of lopen, en wat de voorbije 24 uur mislukte
              of lukte.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_api_token_expiry_seconds{"{token,kind}"}
              </code>
              : seconden tot een API-token of importsleutel verloopt (negatief
              als verlopen); zonder vervaldatum staat hij er niet in.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_logins_24h{"{outcome}"}
              </code>
              : logins van de voorbije 24 uur: success, failed en new_ip (vanaf
              een nog onbekend adres).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_capacity_used_ratio{"{kind,name,location}"}
              </code>
              : bezetting per schijf, datastore of host (0-1).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_capacity_days_left{"{kind,name,location}"}
              </code>
              : dagen tot vol volgens de trend van Onderhoud → Capaciteit;
              ontbreekt zonder groei.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_disk_smart_ok{"{node,device,model}"}
              </code>
              : 1 als SMART in orde is, 0 bij een fout.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_disk_wear_used_ratio{"{node,device,model}"}
              </code>
              : verbruikte levensduur van een SSD (0-1).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_disk_wear_days_left{"{node,device,model}"}
              </code>
              : dagen tot de SSD op is volgens de trend.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_agents{"{state}"}
              </code>
              : agents per toestand (current, outdated, failed, manual, newer,
              unknown).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_agent_outdated{"{node,cluster,version,state,auto}"}
              </code>
              : 1 per agent die bijgewerkt moet worden.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_backup_guests{"{freshness}"}
              </code>
              : bewaakte gasten per stand van hun back-up (ok, stale, missing,
              unknown).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_backup_last_timestamp_seconds
                {"{connection,vmid,name,node,cluster}"}
              </code>
              : tijdstip van de nieuwste back-up; daarnaast
              clusterforge_backup_max_age_seconds met de toegelaten leeftijd.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_update_snapshots{"{node,cluster,host}"}
              </code>
              : snapshots van vóór een update die nog bestaan;
              clusterforge_update_snapshot_oldest_timestamp_seconds geeft de
              oudste.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_security_findings_open{"{severity}"}
              </code>
              : open beveiligingsbevindingen per ernst (kritiek, hoog, middel,
              laag, info); aanvaarde tellen niet.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_updates_pending{"{node,cluster,kind}"}
              </code>
              : openstaande pakketupdates per node; kind=security alleen de
              beveiligingsupdates.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_node_reboot_required{"{node,cluster}"}
              </code>
              : 1 als de node na een update herstart moet worden.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_haproxy_server_problem
                {"{node,backend,server,status,check}"}
              </code>
              : 1 per HAProxy-server die niet UP is; daarnaast
              clusterforge_haproxy_backend_down per backend zonder enige server
              UP en clusterforge_haproxy_nodes.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_agent_last_seen_timestamp_seconds{"{node,cluster}"}
              </code>
              : wanneer de agent zich laatst meldde; time() min deze waarde is
              hoe lang hij stil is.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_database_health{"{database,engine,health}"}
              </code>
              : 1 voor de toestand van elke database zoals Databases ze toont
              (ok, warning, down, unknown); daarnaast
              clusterforge_database_server_ok en
              clusterforge_database_server_connections per server.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_vip_owner_changes_24h{"{address,cluster}"}
              </code>
              : keren dat een VIP de voorbije 24 uur van eigenaar wisselde; een
              VIP zonder wissel staat er niet in.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_syslog_forward_ok
              </code>
              : 1 als het doorsturen naar syslog lukt; alleen als het aanstaat
              (clusterforge_syslog_forward_enabled), met _behind, _sent_total en
              _failing_since_timestamp_seconds.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_login_blocks{"{by}"}
              </code>
              : lopende blokkades van inloggen per gebruikersnaam (user) of IP
              (ip); clusterforge_login_blocked_24h telt de nieuwe van de
              voorbije 24 uur.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_backup_verify_ok{"{cluster,result}"}
              </code>
              : 1 als de laatste back-upcontrole van het cluster slaagde;
              clusterforge_backup_verify_last_timestamp_seconds zegt wanneer ze
              afliep.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_zabbix_problems{"{severity}"}
              </code>
              : open Zabbix-problemen per ernst zoals Monitoring ze toont;
              daarnaast clusterforge_zabbix_level, _problems_unacked, _hosts
              {"{state}"} en _updated_timestamp_seconds.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_drift_findings{"{node,cluster}"}
              </code>
              : afwijkingen van de gewenste staat per node (0 = in orde);
              clusterforge_drift_check_failed als de controle niet lukt, en
              _since_timestamp_seconds.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_failover_test_ok{"{cluster,result}"}
              </code>
              : 1 als de laatste failovertest van het cluster slaagde;
              _last_timestamp_seconds en _unrestored (tests die het cluster niet
              terugzetten).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_publish_read_ok{"{system}"}
              </code>
              : 1 als ClusterForge NPM of Authentik de laatste keer kon lezen;
              clusterforge_publish_read_timestamp_seconds zegt wanneer.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_publish_hosts{"{state}"}
              </code>
              : proxy hosts per toestand (ok, warn, crit);
              clusterforge_publish_host_problem{"{domain,level}"} is 1 per host
              met een probleem.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_crowdsec_nodes{"{state}"}
              </code>
              : nodes met CrowdSec door ClusterForge beheerd (managed) en waarop
              het draait (running); daarnaast clusterforge_crowdsec_bouncers
              {"{state}"} (up, down), _active_bans, _alerts_24h en
              _node_warnings{"{node}"}.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_kube_api_ok{"{cluster,env}"}
              </code>
              : 1 als de Kubernetes-API bij de laatste samenvatting antwoordde.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_kube_nodes, clusterforge_kube_nodes_not_ready
              </code>
              : nodes in het cluster en hoeveel daarvan niet Ready zijn.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_kube_pods{"{state}"}
              </code>
              : pods die draaien (running), wachten (pending) of aandacht vragen
              (problem: blijven herstarten, image niet te halen).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_kube_workloads_not_ready
              </code>
              : workloads die niet doen wat ze moeten.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_kube_synced_timestamp_seconds
              </code>
              : wanneer het cluster laatst samengevat werd.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_problems{"{firewall,level}"}
              </code>
              : problemen die ClusterForge op het firewallcluster ziet, per
              niveau (crit of warn).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_carp_master_ok{"{firewall}"}
              </code>
              : 1 als precies één node MASTER is voor elke CARP-VIP; alleen voor
              HA-paren.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_node_master{"{firewall,node}"}
              </code>
              : 1 als deze firewall MASTER is voor al zijn CARP-VIP&apos;s.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_carp_demotion,
                clusterforge_opnsense_carp_maintenance
              </code>
              : CARP-demotion (hoger dan 0: de node zet zichzelf terug) en
              onderhoudsmodus per node.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_node_online
              </code>
              : 1 als de agent op de firewall recent iets liet horen.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_opnsense_flows_recent{"{firewall,action}"}
              </code>
              : pakketten door de firewall in het vorige en het lopende uur, per
              actie (pass, block, reject). De stromen zelf, per uur en met
              namen, geeft /api/v1/data/flows_hourly.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_outcomes_24h{"{outcome}"}
              </code>
              : meldingen van de laatste 24 uur per uitkomst: sent (los weg),
              bundled (in een bundelbericht), repeat (dezelfde binnen het uur),
              muted (gedempt), limited (boven 30 per uur) of quiet (stille
              uren). Alleen met een meldingskanaal.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_muted{"{event}"}
              </code>
              : 1 per soort melding die nu gedempt is (Instellingen → Meldingen
              → Ruis). Kritieke meldingen komen toch.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_muted_until_timestamp_seconds{"{event}"}
              </code>
              : tot wanneer een soort tijdelijk gedempt is (Unix-tijd);
              ontbreekt als ze voor altijd gedempt is.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_data_reads_total{"{table}"}
              </code>
              : Hoe vaak /api/v1/data deze tabel las sinds de start van de
              server. Ververst Power BI of Grafana nog?
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_data_last_read_timestamp_seconds{"{table}"}
              </code>
              : Wanneer de tabel het laatst gelezen werd (Unix-tijd); alarm
              ClusterForgeDataNietGelezen na twee dagen stilte.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_data_truncated_total{"{table}"}
              </code>
              : Antwoorden van /api/v1/data die op 50.000 rijen afgekapt werden:
              het rapport mist rijen. Vraag een kortere periode.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_data_read_seconds_total{"{table}"}
              </code>
              : Seconden die het ophalen van een tabel samen duurde; gedeeld
              door clusterforge_data_reads_total is het gemiddelde.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_data_last_read_seconds{"{table}"}
              </code>
              : Hoe lang de laatste lezing van een tabel duurde; alarm
              ClusterForgeDataTraag boven 30 seconden.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_muted_count{"{kind}"}
              </code>
              : Hoeveel er nu gedempt is per soort demping: event (een soort),
              title (één titel) en cluster. Ook 0.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_notify_deliveries_24h{"{channel,kind,result}"}
              </code>
              : afleveringen naar een meldingskanaal de laatste 24 uur (zonder
              tests), result ok of failed. Toont een kanaal dat af en toe
              hapert.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_apply_snapshot_failed_24h{"{cluster,environment}"}
              </code>
              : snapshots vóór Toepassen die de voorbije 24 uur mislukten, per cluster met de snapshot aan (Toepassen gaat dan door zonder)
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_accounts{"{kind}"}
              </code>
              : actieve accounts: total, without_2fa, admin_without_2fa (beheerders zonder 2FA; alarm ClusterForgeBeheerderZonder2FA), authentik_linked (aan Authentik gekoppeld), break_glass (lokale noodaccounts), break_glass_untested (break-glass 90 dagen niet gebruikt) en stale (90 dagen geen login, zonder break-glass).
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_rollouts_7d{"{cluster,environment,status}"}
              </code>
              : Toepassen de voorbije 7 dagen per cluster, status succeeded of failed (elk cluster, ook met 0). Alarm ClusterForgeToepassenMislukt boven 2 mislukte.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_oidc{"{kind}"}
              </code>
              : inloggen via Authentik: enabled (1 als het aan staat) en reachable (1 als Authentik antwoordt). Alarmen ClusterForgeAuthentikOnbereikbaar, ClusterForgeGeenBreakGlass en ClusterForgeBreakGlassNietGetest.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_rollout_last_duration_seconds{"{cluster,environment}"}
              </code>
              : duur van de laatste geslaagde Toepassen per cluster, in seconden (backlog 352). Alarm ClusterForgeToepassenTraag.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_db_stuck{"{node,cluster,environment,mode}"}
              </code>
              : 1 als een MariaDB-node nu vastzit volgens het zelfherstel; mode is de stand (auto, notify, off). Alarm ClusterForgeMariaDBVast (backlog 356)
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_db_stuck_seconds{"{node,cluster,environment}"}
              </code>
              : hoe lang een MariaDB-node al vastzit, in seconden
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_db_stuck_actions_24h{"{cluster,action}"}
              </code>
              : ingrepen van het zelfherstel in 24 uur: detected, killed, restarted, alarm. Alarm ClusterForgeMariaDBGeeftOp
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_vip_owned{"{cluster,address,owner}"}
              </code>
              : 1 met eigenaar, 0 zonder.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_certificate_expiry_seconds
                {"{name,where,source,letsencrypt}"}
              </code>
              : seconden tot het certificaat verloopt.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_database_up
              </code>
              ,{" "}
              <code className="font-mono text-xs">
                clusterforge_database_ping_seconds
              </code>
              ,{" "}
              <code className="font-mono text-xs">
                clusterforge_victoriametrics_up
              </code>{" "}
              ,{" "}
              <code className="font-mono text-xs">
                clusterforge_database_connections{"{state}"}
              </code>
              ,{" "}
              <code className="font-mono text-xs">clusterforge_goroutines</code>
              ,{" "}
              <code className="font-mono text-xs">
                clusterforge_build_info{"{version}"}
              </code>{" "}
              en{" "}
              <code className="font-mono text-xs">
                clusterforge_process_start_time_seconds
              </code>
              : de gezondheid van de server zelf.
            </li>
            <li>
              <code className="font-mono text-xs">
                clusterforge_attention_items{"{tone}"}
              </code>{" "}
              en per regel{" "}
              <code className="font-mono text-xs">
                clusterforge_attention_item{"{id,tone}"}
              </code>
              : wat in Wat moet ik doen staat.
            </li>
          </ul>
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Voorbeelden van alarmen</h3>
              <div className="flex flex-wrap gap-2 print:hidden">
                <Select
                  className="w-auto py-1 text-xs"
                  value={alertGroup}
                  onChange={(e) => setAlertGroup(e.target.value)}
                  aria-label="Groep van alarmen"
                >
                  <option value="">Alle {promAlerts.length} alarmen</option>
                  {promAlertGroups().map((g) => (
                    <option key={g} value={g}>
                      {g} (
                      {promAlerts.filter((a) => promAlertGroup(a) === g).length}
                      )
                    </option>
                  ))}
                </Select>
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  onClick={() => void copyText(promAlertsYAML(shownAlerts))}
                >
                  Kopiëren
                </Button>
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  onClick={() => downloadPromAlerts(shownAlerts)}
                >
                  Downloaden als clusterforge-alerts.yml
                </Button>
              </div>
            </div>
            <p className="mb-2 text-xs text-slate-500">
              Een regelbestand voor Prometheus: zet het naast prometheus.yml en
              voeg het toe onder <code className="font-mono">rule_files</code>.
              Pas de drempels gerust aan.
            </p>
            <pre className="max-h-96 overflow-auto rounded-md bg-slate-900 p-3 font-mono text-xs text-slate-100">
              {promAlertsYAML(shownAlerts)}
            </pre>
          </div>
        </div>
      </Card>
    </div>
  );
}
