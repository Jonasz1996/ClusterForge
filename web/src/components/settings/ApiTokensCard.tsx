"use client";

import { askConfirm } from "@/components/Confirm";
import { Modal } from "@/components/Modal";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ago } from "@/components/inventory/bits";
import { CopyBlock } from "@/components/inventory/InstallAgent";
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Select,
} from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import {
  homepageYaml,
  useApiTokens,
  useCreateApiToken,
  useDashboardPreview,
  useDeleteApiToken,
  useClearKnownIps,
  useRotateApiToken,
  useUpdateApiToken,
  ttlOf,
  type ApiToken,
  type DashboardCluster,
} from "@/lib/apitokens";
import { useClusters } from "@/lib/inventory";
import { usePluginOn } from "@/lib/plugins";

const title = "Dashboard-API (homepage)";
const defaultBase = "/api/dashboard/v1";

// ApiTokensCard beheert de API-tokens waarmee een eigen dashboard (homepage)
// per cluster de belangrijkste cijfers leest. Een token kan alleen lezen; het
// token zelf ziet de beheerder één keer, met een kant-en-klare services.yaml.
export function ApiTokensCard({ isAdmin }: { isAdmin: boolean }) {
  const tokens = useApiTokens(isAdmin);
  const [creating, setCreating] = useState(() => hasPendingToken());
  const [origin] = useState(() =>
    typeof window === "undefined" ? "" : window.location.origin,
  );
  const base = tokens.data?.base_path ?? defaultBase;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span>{title}</span>
          {isAdmin && !creating && (
            <Button onClick={() => setCreating(true)}>Token maken</Button>
          )}
        </span>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Een eigen dashboard leest per cluster de status, health score, nodes
          online, wie het VIP heeft, de database, open incidenten, updates,
          CrowdSec en de firewall. Met een API-token, alleen lezen, als{" "}
          <code className="font-mono text-xs">Authorization: Bearer cfa_…</code>
          . De velden zijn plat, zodat de customapi-tegel van homepage ze
          rechtstreeks toont.
        </p>
        <p className="text-slate-600 dark:text-slate-400">
          Importsleutels (<code className="font-mono text-xs">cfi_…</code>) voor
          het pentestsysteem beheer je bij{" "}
          <Link
            href="/kwetsbaarheden/scans"
            className="text-brand-600 hover:underline dark:text-brand-500"
          >
            Kwetsbaarheden → Scans
          </Link>
          , onder Automatisch importeren: met een vervaldatum, vernieuwen en
          intrekken. Voorbeelden in curl, Python, PowerShell en Go staan in de{" "}
          <Link
            href="/instellingen/api"
            className="text-brand-600 hover:underline dark:text-brand-500"
          >
            API-handleiding
          </Link>
          .
        </p>
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[14rem_1fr]">
          <dt className="text-slate-500">Eén cluster</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/clusters/&lt;slug&gt;
            </code>
            <span className="text-slate-500">
              {" "}
              (met ?strict=1: HTTP 503 als het cluster niet in orde is)
            </span>
          </dd>
          <dt className="text-slate-500">Alle clusters (lijst)</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/clusters
            </code>
          </dd>
          <dt className="text-slate-500">Beveiliging (SOC)</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/soc
            </code>
            <span className="text-slate-500">
              {" "}
              (alleen met een token voor alle clusters; ?strict=1: HTTP 503
              vanaf niveau verhoogd)
            </span>
          </dd>
          <dt className="text-slate-500">Zabbix</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/zabbix
            </code>
            <span className="text-slate-500">
              {" "}
              (problemen per ernst, bereikbare hosts, proxy en HA;
              ?cluster=&lt;slug&gt; voor één cluster; ?strict=1: HTTP 503 vanaf
              probleem)
            </span>
          </dd>
          <dt className="text-slate-500">OPNsense</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/opnsense
            </code>
            <span className="text-slate-500">
              {" "}
              (MASTER, VIP&apos;s, firewalls online, problemen en
              onderhoudsmodus; ?strict=1: HTTP 503 als het niet gezond is)
            </span>
          </dd>
          <dt className="text-slate-500">Samenvatting + clusters</dt>
          <dd>
            <code className="text-xs break-all">
              {origin}
              {base}/
            </code>
          </dd>
        </dl>
        {isAdmin && creating && (
          <CreateToken
            origin={origin}
            base={base}
            onClose={() => setCreating(false)}
          />
        )}
        {isAdmin && tokens.data && <TokenList items={tokens.data.items} />}
        {!isAdmin && (
          <p className="text-slate-500">
            Alleen een beheerder maakt of trekt tokens in.
          </p>
        )}
        <Preview />
      </div>
    </Card>
  );
}

function TokenList({ items }: { items: ApiToken[] }) {
  const remove = useDeleteApiToken();
  const rotate = useRotateApiToken();
  const clearIps = useClearKnownIps();
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(
    null,
  );
  const [now] = useState(() => Date.now());
  const [editing, setEditing] = useState<ApiToken | null>(null);
  if (items.length === 0)
    return <p className="text-slate-500">Nog geen tokens.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Naam</th>
            <th className="py-1 pr-3 font-medium">Token</th>
            <th className="py-1 pr-3 font-medium">Clusters</th>
            <th className="py-1 pr-3 font-medium">Waarvoor</th>
            <th className="py-1 pr-3 font-medium">Verloopt</th>
            <th className="py-1 pr-3 font-medium">Laatst gebruikt</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((t) => {
            const expired =
              !!t.expires_at && new Date(t.expires_at).getTime() < now;
            return (
              <tr key={t.id}>
                <td className="py-2 pr-3">{t.name}</td>
                <td className="py-2 pr-3">
                  <code className="text-xs">{t.prefix}…</code>
                </td>
                <td className="py-2 pr-3">
                  {t.cluster_names.length ? t.cluster_names.join(", ") : "alle"}
                </td>
                <td className="py-2 pr-3">
                  {t.scopes.length ? t.scopes.join(", ") : "dashboard"}
                  {t.rate === "high" && (
                    <span className="ml-2">
                      <Badge tone="slate">ruime rem</Badge>
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3">
                  {expired ? (
                    <Badge tone="red">verlopen</Badge>
                  ) : t.expires_at ? (
                    new Date(t.expires_at).toLocaleDateString("nl-BE")
                  ) : (
                    "nooit"
                  )}
                </td>
                <td className="py-2 pr-3">
                  {ago(t.last_used_at, now)}
                  {t.last_used_ip && (
                    <span className="text-slate-500"> · {t.last_used_ip}</span>
                  )}
                  {(t.known_ips?.length ?? 0) > 1 && (
                    <span className="block text-xs text-slate-500">
                      <span
                        title={`Gekende adressen (oudste eerst): ${(t.known_ips ?? []).join(", ")}`}
                      >
                        {t.known_ips!.length} adressen:{" "}
                        {t.known_ips!.slice(-5).reverse().join(", ")}
                        {t.known_ips!.length > 5 && " …"}
                      </span>{" "}
                      <button
                        type="button"
                        className="underline"
                        disabled={clearIps.isPending}
                        onClick={async () => {
                          if (
                            await askConfirm(
                              `De ${t.known_ips!.length} gekende adressen van "${t.name}" wissen? Het token blijft werken; het volgende gebruik staat weer als eerste gebruik in het logboek.`,
                              { confirmLabel: "Wissen" },
                            )
                          )
                            clearIps.mutate(t.id);
                        }}
                      >
                        wissen
                      </button>
                    </span>
                  )}
                  <UsageBars days={t.usage_14d} />
                  {!!t.limited_24h && (
                    <span
                      className="ml-2"
                      title="Zoveel aanvragen kregen de voorbije 24 uur 429 (te veel aanvragen). Vraagt het dashboard te vaak?"
                    >
                      <Badge tone="amber">{`${t.limited_24h}× geremd`}</Badge>
                    </span>
                  )}
                </td>
                <td className="space-x-1 py-2 text-right whitespace-nowrap">
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-xs"
                    onClick={() => setEditing(t)}
                  >
                    Wijzigen
                  </Button>
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-xs"
                    disabled={rotate.isPending}
                    onClick={async () => {
                      const days = ttlOf(t);
                      if (
                        await askConfirm(
                          `Token "${t.name}" vernieuwen? Je krijgt een nieuw geheim met dezelfde scope en clusters${days ? `, ${days} dagen geldig` : ""}. Het oude werkt meteen niet meer: zet het nieuwe in het dashboard of de scraper.`,
                          { confirmLabel: "Vernieuwen" },
                        )
                      )
                        rotate.mutate(
                          { id: t.id, ttl_days: days },
                          {
                            onSuccess: (d) =>
                              setFresh({ name: t.name, token: d.token }),
                          },
                        );
                    }}
                  >
                    Vernieuwen
                  </Button>
                  <Button
                    variant="secondary-danger"
                    className="px-2 py-1 text-xs"
                    disabled={remove.isPending}
                    onClick={async () => {
                      if (
                        await askConfirm(
                          `Token "${t.name}" intrekken? Het dashboard dat het gebruikt, krijgt meteen 401.`,
                        )
                      )
                        remove.mutate(t.id);
                    }}
                  >
                    Intrekken
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rotate.error && (
        <Alert>
          {rotate.error instanceof Error
            ? rotate.error.message
            : "Vernieuwen mislukte"}
        </Alert>
      )}
      {editing && (
        <EditToken token={editing} onClose={() => setEditing(null)} />
      )}
      {fresh && (
        <div className="mt-3 space-y-2">
          <p>
            Nieuw geheim voor <strong>{fresh.name}</strong>. Je ziet het maar
            één keer; het oude werkt niet meer.
          </p>
          <CopyBlock text={fresh.token} />
          <Button variant="secondary" onClick={() => setFresh(null)}>
            Klaar
          </Button>
        </div>
      )}
    </div>
  );
}

// AI-API (plugin ai, Jonas 7/12): drie niveaus, elk een vaste set scopes.
// Een AI-token geldt altijd voor alle clusters (de AI leest het geheel).
const aiPresets = {
  "ai-read": ["ai.read"],
  "ai-logs": ["ai.read", "ai.logs"],
  "ai-propose": ["ai.read", "ai.logs", "ai.propose"],
} as const;
type AiPreset = keyof typeof aiPresets;
type Scope = "" | "dashboard" | "pentest" | "metrics" | AiPreset;
type ScopeName = NonNullable<Parameters<ReturnType<typeof useCreateApiToken>["mutateAsync"]>[0]["scopes"]>[number];

function isAiScope(s: Scope): s is AiPreset {
  return s in aiPresets;
}

// scopeOf leest de keuze terug uit de scopes van een token.
function scopeOf(scopes: string[]): Scope {
  if (scopes.includes("ai.propose")) return "ai-propose";
  if (scopes.includes("ai.logs")) return "ai-logs";
  if (scopes.includes("ai.read")) return "ai-read";
  return (scopes[0] ?? "") as Scope;
}

function scopesFor(s: Scope): ScopeName[] {
  if (s === "") return [];
  if (isAiScope(s)) return [...aiPresets[s]];
  return [s];
}

// allClusters: metrics en de AI-API gelden voor alle clusters.
function allClusters(s: Scope): boolean {
  return s === "metrics" || isAiScope(s);
}

function ScopeOptions({ ai }: { ai: boolean }) {
  return (
    <>
      <option value="">Dashboard-API (zoals voorheen)</option>
      <option value="dashboard">Alleen de dashboard-API</option>
      <option value="pentest">Alleen de pentest-inventaris</option>
      <option value="metrics">Metrics en data (Prometheus, Power BI)</option>
      {ai && (
        <>
          <option value="ai-read">AI-API: lezen (ai.read)</option>
          <option value="ai-logs">AI-API: lezen en logs (ai.read, ai.logs)</option>
          <option value="ai-propose">AI-API: lezen, logs en acties voorstellen (+ ai.propose)</option>
        </>
      )}
    </>
  );
}

const aiHint =
  "De AI-API (/api/ai/v1) voor een AI-programma: het tool-schema, lezen met de rechten van een viewer zonder geheimen, en acties die alleen voorstellen worden tot een beheerder ze bevestigt. Alles komt in het auditlog van de AI. Geldt altijd voor alle clusters.";

// aiSnippet laat zien hoe een programma de AI-API gebruikt.
function aiSnippet(origin: string, token: string): string {
  const h = `-H "Authorization: Bearer ${token}"`;
  return [
    "# Wat het token mag, en de tools in het formaat van je model (openai, ollama, anthropic):",
    `curl -s ${h} ${origin}/api/ai/v1/`,
    `curl -s ${h} "${origin}/api/ai/v1/tools?format=openai"`,
    "# Een tool aanroepen (lezen):",
    `curl -s -X POST ${h} -H "Content-Type: application/json" -d '{}' ${origin}/api/ai/v1/tools/aandacht`,
    "# De hele toestand als tekst voor de context van het model:",
    `curl -s ${h} "${origin}/api/ai/v1/state?format=text"`,
  ].join("\n");
}

// EditToken wijzigt naam, scope, clusters en rem; het geheim blijft, dus
// het dashboard of de scraper merkt niets (backlog 91).
function EditToken({
  token,
  onClose,
}: {
  token: ApiToken;
  onClose: () => void;
}) {
  const clusters = useClusters();
  const update = useUpdateApiToken();
  const [name, setName] = useState(token.name);
  const [scope, setScope] = useState<Scope>(scopeOf(token.scopes));
  const aiOn = usePluginOn("ai");
  const [picked, setPicked] = useState<string[]>(token.cluster_ids);
  const [rate, setRate] = useState<"normal" | "high">(token.rate ?? "normal");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await update.mutateAsync({
        id: token.id,
        body: {
          name,
          scopes: scopesFor(scope),
          cluster_ids: allClusters(scope) ? [] : picked,
          rate,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Er ging iets mis.");
    }
  }

  return (
    <Modal title={`Token "${token.name}" wijzigen`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Het geheim blijft hetzelfde: wat het token gebruikt, werkt gewoon
          verder met de nieuwe instellingen.
        </p>
        {error && <Alert>{error}</Alert>}
        <Field label="Naam" htmlFor="api-token-edit-name">
          <Input
            id="api-token-edit-name"
            value={name}
            maxLength={100}
            required
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Waarvoor" htmlFor="api-token-edit-scope" hint={isAiScope(scope) ? aiHint : undefined}>
          <Select
            id="api-token-edit-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            <ScopeOptions ai={aiOn || isAiScope(scope)} />
          </Select>
        </Field>
        {!allClusters(scope) && (
          <div>
            <span className="mb-1 block text-sm font-medium">Clusters</span>
            <p className="mb-2 text-xs text-slate-500">
              Niets aangevinkt = alle clusters.
            </p>
            <div className="grid gap-1 sm:grid-cols-2">
              {(clusters.data ?? []).map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={picked.includes(c.id)}
                    onChange={(e) =>
                      setPicked(
                        e.target.checked
                          ? [...picked, c.id]
                          : picked.filter((id) => id !== c.id),
                      )
                    }
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </div>
        )}
        <Field label="Rem" htmlFor="api-token-edit-rate">
          <Select
            id="api-token-edit-rate"
            value={rate}
            onChange={(e) => setRate(e.target.value as "normal" | "high")}
          >
            <option value="normal">Normaal (60 meteen, 2 per seconde)</option>
            <option value="high">Ruim (300 meteen, 10 per seconde)</option>
          </Select>
        </Field>
        <div className="flex gap-2">
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? "Opslaan…" : "Opslaan"}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Testlijst 3, N22: een nieuw token blijft staan (ook na een andere pagina,
// in dezelfde tab) tot je "Ik heb het gekopieerd" aanklikt.
const pendingKey = "cf-api-token-pending";
type Pending = { token: string; picked: string[]; metrics?: boolean; ai?: boolean };

function readPending(): Pending | null {
  try {
    const raw = window.sessionStorage.getItem(pendingKey);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

function writePending(p: Pending | null) {
  try {
    if (p) window.sessionStorage.setItem(pendingKey, JSON.stringify(p));
    else window.sessionStorage.removeItem(pendingKey);
  } catch {
    // Zonder opslag blijft het token alleen op deze pagina staan.
  }
}

export function hasPendingToken(): boolean {
  return typeof window !== "undefined" && readPending() !== null;
}

function CreateToken({
  origin,
  base,
  onClose,
}: {
  origin: string;
  base: string;
  onClose: () => void;
}) {
  const clusters = useClusters();
  const create = useCreateApiToken();
  const [pending] = useState(() =>
    typeof window === "undefined" ? null : readPending(),
  );
  const [name, setName] = useState("homepage");
  const [picked, setPicked] = useState<string[]>(pending?.picked ?? []);
  const [ttl, setTtl] = useState("0");
  const [rate, setRate] = useState<"normal" | "high">("normal");
  // Backlog 45: waarvoor het token dient. Leeg = alle lees-routes behalve
  // pentest en metrics, die een eigen scope vragen.
  const [scope, setScope] = useState<Scope>(
    pending?.metrics ? "metrics" : pending?.ai ? "ai-read" : "",
  );
  const aiOn = usePluginOn("ai");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(pending?.token ?? null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await create.mutateAsync({
        name,
        cluster_ids: allClusters(scope) ? [] : picked,
        ttl_days: Number(ttl),
        rate,
        scopes: scopesFor(scope),
      });
      setToken(res.token);
      writePending({ token: res.token, picked, metrics: scope === "metrics", ai: isAiScope(scope) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Er ging iets mis.");
    }
  }

  if (token) {
    const shown = (clusters.data ?? []).filter(
      (c) => picked.length === 0 || picked.includes(c.id),
    );
    return (
      <div className="space-y-3 rounded-md border border-slate-200 p-4 dark:border-slate-800">
        <Alert kind="success">
          Token gemaakt. Kopieer het nu: het blijft hier staan (ook als je even
          naar een andere pagina gaat) tot je op &quot;Ik heb het
          gekopieerd&quot; klikt. Daarna toont ClusterForge het niet opnieuw.
        </Alert>
        <CopyBlock text={token} />
        {scope === "metrics" ? (
          <>
            <p className="text-slate-600 dark:text-slate-400">
              Voor VictoriaMetrics of Prometheus (scrape_configs):
            </p>
            <CopyBlock text={scrapeYaml(origin, token)} />
          </>
        ) : isAiScope(scope) ? (
          <>
            <p className="text-slate-600 dark:text-slate-400">
              Voor een AI-programma (meer in de API-handleiding):
            </p>
            <CopyBlock text={aiSnippet(origin, token)} />
          </>
        ) : (
          <>
            <p className="text-slate-600 dark:text-slate-400">
              Voor homepage: plak dit in Dashboard bewerken → importeren
              (services.yaml). Elke cluster wordt een tegel; het token komt
              versleuteld bij de geheimen. Kies zelf welke velden je wilt
              (hoogstens 8 per tegel).
            </p>
            <CopyBlock
              text={homepageYaml(
                origin,
                base,
                token,
                shown,
                picked.length === 0,
              )}
            />
          </>
        )}
        <Button
          onClick={() => {
            writePending(null);
            onClose();
          }}
        >
          Ik heb het gekopieerd
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-md border border-slate-200 p-4 dark:border-slate-800"
    >
      {error && <Alert>{error}</Alert>}
      <Field
        label="Naam"
        htmlFor="api-token-name"
        hint="Waarvoor het token dient, bv. homepage."
      >
        <Input
          id="api-token-name"
          value={name}
          maxLength={100}
          required
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field
        label="Waarvoor"
        htmlFor="api-token-scope"
        hint={
          scope === "metrics"
            ? `Alleen ${origin}/api/v1/metrics in het Prometheus-formaat, voor een scraper. Geldt altijd voor alle clusters.`
            : isAiScope(scope)
              ? aiHint
              : "Least-privilege: een token voor één doel kan niets anders lezen."
        }
      >
        <Select
          id="api-token-scope"
          value={scope}
          onChange={(e) => setScope(e.target.value as Scope)}
        >
          <ScopeOptions ai={aiOn} />
        </Select>
      </Field>
      {!allClusters(scope) && (
        <div>
          <span className="mb-1 block text-sm font-medium">Clusters</span>
          <p className="mb-2 text-xs text-slate-500">
            Niets aangevinkt = alle clusters, ook clusters die er later
            bijkomen.
          </p>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {(clusters.data ?? []).map((c) => (
              <label key={c.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={picked.includes(c.id)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked
                        ? [...picked, c.id]
                        : picked.filter((id) => id !== c.id),
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        </div>
      )}
      <Field label="Geldig" htmlFor="api-token-ttl">
        <Select
          id="api-token-ttl"
          value={ttl}
          onChange={(e) => setTtl(e.target.value)}
        >
          <option value="0">Altijd (tot je het intrekt)</option>
          <option value="7">7 dagen</option>
          <option value="30">30 dagen</option>
          <option value="90">90 dagen</option>
          <option value="365">1 jaar</option>
        </Select>
      </Field>
      <Field label="Rem" htmlFor="api-token-rate">
        <Select
          id="api-token-rate"
          value={rate}
          onChange={(e) => setRate(e.target.value as "normal" | "high")}
        >
          <option value="normal">Normaal (60 meteen, 2 per seconde)</option>
          <option value="high">
            Ruim (300 meteen, 10 per seconde), voor een scraper met veel doelen
          </option>
        </Select>
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Maken…" : "Token maken"}
        </Button>
        <Button type="button" variant="secondary" onClick={onClose}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}

// Preview toont wat de API nu per cluster teruggeeft.
function Preview() {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const q = useDashboardPreview(open);
  const clusters = q.data?.clusters ?? [];
  const cur: DashboardCluster | undefined =
    clusters.find((c) => c.slug === slug) ?? clusters[0];
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Voorbeeld van het antwoord
      </Button>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={cur?.slug ?? ""}
          onChange={(e) => setSlug(e.target.value)}
          className="max-w-xs"
        >
          {clusters.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Verbergen
        </Button>
      </div>
      {cur ? (
        <pre className="max-h-96 overflow-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100 dark:bg-black">
          {JSON.stringify(cur, null, 2)}
        </pre>
      ) : (
        <p className="text-slate-500">
          {q.isLoading ? "Laden…" : "Nog geen clusters."}
        </p>
      )}
    </div>
  );
}

// scrapeYaml is een scrape-job voor de metrics van ClusterForge zelf.
function scrapeYaml(origin: string, token: string) {
  let u: URL | null = null;
  try {
    u = new URL(origin);
  } catch {
    u = null;
  }
  return [
    "- job_name: clusterforge",
    "  metrics_path: /api/v1/metrics",
    `  scheme: ${u ? u.protocol.replace(":", "") : "https"}`,
    "  authorization:",
    `    credentials: ${token}`,
    "  static_configs:",
    `    - targets: ["${u ? u.host : origin}"]`,
  ].join("\n");
}

// UsageBars toont de aanvragen per dag van de laatste 14 dagen (backlog
// 117), oudste links en vandaag rechts.
export function UsageBars({ days }: { days?: number[] }) {
  const total = (days ?? []).reduce((a, b) => a + b, 0);
  if (!days || total === 0) return null;
  const max = Math.max(...days);
  return (
    <span
      className="mt-1 flex h-4 items-end gap-px"
      title={`${total.toLocaleString("nl-BE")} aanvragen in 14 dagen; vandaag ${days[days.length - 1].toLocaleString("nl-BE")}`}
      aria-label={`${total} aanvragen in 14 dagen`}
    >
      {days.map((n, i) => (
        <span
          key={i}
          className={
            n > 0 ? "w-1.5 bg-sky-500" : "w-1.5 bg-slate-200 dark:bg-slate-700"
          }
          style={{
            height: n > 0 ? `${Math.max(15, (n / max) * 100)}%` : "2px",
          }}
        />
      ))}
    </span>
  );
}
