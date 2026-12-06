"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Badge, Button, Field, Input } from "@/components/ui";
import {
  useCssthema,
  useSaveCssthema,
  useSyncCssthema,
  useTestCssthema,
  type CssthemaPage,
  type CssthemaSettings,
  type CssthemaView,
} from "@/lib/publish";

// CssthemaLink (30/11): de koppeling met cssthema. De agent op de node van
// elke gepubliceerde app haalt de pagina van die app op (rechtstreeks op de
// node, zonder Authentik ervoor) en ClusterForge levert hem aan cssthema, zodat
// je het thema daar op de echte, actuele pagina test. Na een update van de app
// volgt binnen vijf minuten een nieuwe pagina, anders elke zes uur.

const tone = {
  verstuurd: "green",
  ongewijzigd: "slate",
  overgeslagen: "amber",
  fout: "red",
} as const;

// roundText vat een ronde van "Nu ophalen" samen, bv. "3 verstuurd, 1 fout".
export function roundText(round: Record<string, number>) {
  const order = ["verstuurd", "ongewijzigd", "overgeslagen", "fout", "uitgesteld"];
  const parts = order
    .filter((s) => round[s])
    .map((s) => `${round[s]} ${s}`);
  return parts.length
    ? `Klaar: ${parts.join(", ")}.`
    : "Klaar: geen pagina's om op te halen.";
}

// nextText zegt wat de volgende automatische ronde (elke vijf minuten) doet.
export function nextText(next: { due: number; sample: string[]; at?: string }, now = Date.now()) {
  if (next.due > 0) {
    const more = next.due > next.sample.length ? ", …" : "";
    const round = next.due >= 20 ? " (20 per ronde)" : "";
    return `Volgende ronde: ${next.due} pagina's aan de beurt${round}: ${next.sample.join(", ")}${more}.`;
  }
  if (!next.at) return "Volgende ronde: niets aan de beurt.";
  const at = Date.parse(next.at);
  const when =
    at <= now
      ? "nu"
      : `om ${new Date(at).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" })}`;
  return `Volgende ronde: niets aan de beurt; de eerste pagina komt ${when} terug.`;
}

// pagesCsv maakt een CSV (puntkomma's, zoals Excel in België hem opent) van
// de getoonde pagina's.
export function pagesCsv(pages: CssthemaPage[]) {
  const cell = (v: string | number | boolean | undefined) => {
    // Een cel die met = + - @ begint ziet Excel als formule: ' ervoor.
    const t = String(v ?? "").replace(/^[=+\-@]/, "'$&");
    return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const head = ["host", "pagina", "pad", "node", "app", "versie", "stand", "uitleg", "uit", "gecontroleerd", "verstuurd", "mislukt_sinds", "snapshot"];
  const rows = pages.map((p) => [p.domain, p.page, p.path, p.node, p.app, p.version, p.status, p.detail, p.off ? "ja" : "", p.checked_at, p.sent_at, p.failing_since, p.snapshot_id]);
  return [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

function downloadCsv(pages: CssthemaPage[]) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + pagesCsv(pages)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `cssthema-paginas-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// startText en parseStarts: startpaden als "plex.jbogaert.be=/web, …".
function startText(m: Record<string, string> = {}) {
  return Object.entries(m)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, p]) => `${d}=${p}`)
    .join(", ");
}

function parseStarts(v: string) {
  const out: Record<string, string> = {};
  for (const part of v.split(",")) {
    const [d, p] = part.split("=").map((x) => x?.trim() ?? "");
    if (d && p) out[d.toLowerCase()] = p.startsWith("/") ? p : `/${p}`;
  }
  return out;
}

// badParts geeft de stukken die geen "domein=pad" zijn; parseStarts en
// parseHosts zouden ze stil weglaten.
export function badParts(v: string) {
  return v
    .split(",")
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const bits = part.split("=").map((x) => x.trim());
      return bits.length !== 2 || !bits[0] || !bits[1] || /\s/.test(bits[0]);
    });
}

function BadParts({ parts }: { parts: string[] }) {
  if (parts.length === 0) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
      Niet begrepen: {parts.map((p) => `"${p}"`).join(", ")}. Schrijf domein=pad, gescheiden
      door komma&apos;s.
    </p>
  );
}

// hostText en parseHosts: extra pagina's per host als "grafana.jbogaert.be=/login, …".
function hostText(m: Record<string, string[]> = {}) {
  return Object.entries(m)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([d, paths]) => paths.map((p) => `${d}=${p}`))
    .join(", ");
}

function parseHosts(v: string) {
  const out: Record<string, string[]> = {};
  for (const part of v.split(",")) {
    const [d, p] = part.split("=").map((x) => x?.trim() ?? "");
    if (!d || !p) continue;
    const key = d.toLowerCase();
    out[key] = [...(out[key] ?? []), p.startsWith("/") ? p : `/${p}`];
  }
  return out;
}

function exact(v: string) {
  return new Date(v).toLocaleString("nl-BE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// ago geeft een tijd als "5 min geleden"; ouder dan een week wordt een datum.
export function ago(v: string, now: number = Date.now()) {
  const s = Math.round((now - Date.parse(v)) / 1000);
  if (!Number.isFinite(s)) return "–";
  if (s < 60) return "net";
  if (s < 3600) return `${Math.floor(s / 60)} min geleden`;
  if (s < 86400) return `${Math.floor(s / 3600)} u geleden`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d geleden`;
  return new Date(v).toLocaleDateString("nl-BE", {
    day: "2-digit",
    month: "2-digit",
  });
}

function When({ v }: { v?: string }) {
  if (!v) return <>–</>;
  return (
    <time dateTime={v} title={exact(v)}>
      {ago(v)}
    </time>
  );
}

export function CssthemaLink({
  admin,
  onClose,
}: {
  admin: boolean;
  onClose: () => void;
}) {
  const q = useCssthema();
  return (
    <Modal title="Pagina's naar cssthema" onClose={onClose} wide>
      {q.data ? (
        <Body v={q.data} admin={admin} />
      ) : q.isError ? (
        <Alert>{(q.error as Error).message}</Alert>
      ) : (
        <p className="text-sm text-slate-500">Laden…</p>
      )}
    </Modal>
  );
}

function Body({ v, admin }: { v: CssthemaView; admin: boolean }) {
  const st = v.settings;
  const [enabled, setEnabled] = useState(st.enabled);
  const [url, setUrl] = useState(st.url || "http://192.168.114.154");
  const [key, setKey] = useState("");
  const [skip, setSkip] = useState(st.skip.join(", "));
  const [extra, setExtra] = useState(st.extra_paths.join(", "));
  const [starts, setStarts] = useState(startText(st.start_paths));
  const [hosts, setHosts] = useState(hostText(st.host_paths));
  const save = useSaveCssthema();
  const sync = useSyncCssthema();
  const test = useTestCssthema();
  const words = skip
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
  const paths = extra
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
  const badStarts = badParts(starts);
  const badHosts = badParts(hosts);
  const dirty =
    enabled !== st.enabled ||
    url !== st.url ||
    key !== "" ||
    words.join(",") !== st.skip.join(",") ||
    paths.join(",") !== st.extra_paths.join(",") ||
    startText(parseStarts(starts)) !== startText(st.start_paths) ||
    hostText(parseHosts(hosts)) !== hostText(st.host_paths);

  return (
    <div className="space-y-4 text-sm">
      <p className="text-slate-600 dark:text-slate-400">
        De agent op de node van elke gepubliceerde app haalt de pagina van die
        app op, met de gelinkte CSS, rechtstreeks op de node en dus zonder
        Authentik ervoor. ClusterForge levert hem aan cssthema; daar staat hij
        bij Services met het label ClusterForge en test je je thema in de editor
        op de echte pagina. Na een update van de app komt er binnen vijf minuten
        een nieuwe pagina, anders elke zes uur. Ook herkende webdiensten zonder
        proxy host gaan mee, als <code>dienst.node</code> (of{" "}
        <code>dienst.cluster</code> als hij op elke node draait); zet er een uit
        zoals een gewone host.
      </p>
      {admin && (
        <div className="space-y-3 rounded border border-slate-200 p-3 dark:border-slate-800">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Pagina&apos;s automatisch naar cssthema sturen
          </label>
          <Field
            label="Adres van cssthema"
            htmlFor="ct-url"
            hint="Het LAN-adres van het dashboard, zonder /api/v1."
          >
            <Input
              id="ct-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </Field>
          <Field
            label={
              st.has_key
                ? `API-key (leeg laten = de bewaarde ${st.key_hint ? `${st.key_hint}… ` : ""}houden)`
                : "API-key"
            }
            htmlFor="ct-key"
            hint="In cssthema: Beheer → API-keys → nieuwe key met alleen scope snapshots:push (kan enkel pagina's aanleveren). Begint met ct_."
          >
            <Input
              id="ct-key"
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </Field>
          <Field
            label="Niet ophalen (woorden in de host, komma's)"
            htmlFor="ct-skip"
          >
            <Input
              id="ct-skip"
              value={skip}
              placeholder="vault, test"
              onChange={(e) => setSkip(e.target.value)}
            />
          </Field>
          <Field
            label="Extra pagina's per host (paden, komma's)"
            htmlFor="ct-extra"
            hint="Naast de startpagina, hoogstens vijf. Een app zonder dat pad slaat het over."
          >
            <Input
              id="ct-extra"
              value={extra}
              placeholder="/login, /settings"
              onChange={(e) => setExtra(e.target.value)}
            />
          </Field>
          <Field
            label="Startpad per host (domein=pad, komma's)"
            htmlFor="ct-starts"
            hint="Voor een app die niet op / staat, zoals Plex op /web. Andere hosts beginnen op /."
          >
            <Input
              id="ct-starts"
              value={starts}
              placeholder="plex.jbogaert.be=/web"
              onChange={(e) => setStarts(e.target.value)}
            />
            <BadParts parts={badStarts} />
          </Field>
          <Field
            label="Extra pagina's voor één host (domein=pad, komma's)"
            htmlFor="ct-hosts"
            hint="Bovenop de extra pagina's hierboven, hoogstens vijf per host."
          >
            <Input
              id="ct-hosts"
              value={hosts}
              placeholder="grafana.jbogaert.be=/dashboards"
              onChange={(e) => setHosts(e.target.value)}
            />
            <BadParts parts={badHosts} />
          </Field>
          {st.plain_public && (
            <Alert kind="info">
              Het adres gebruikt gewoon http naar een host buiten het LAN: de key gaat dan
              onversleuteld over het netwerk. Gebruik het LAN-adres van cssthema (bv.
              http://192.168.114.154) of https.
            </Alert>
          )}
          {st.key_broad && (
            <Alert kind="info">
              De bewaarde key mag meer dan pagina&apos;s aanleveren. Maak in cssthema een key met
              alleen scope snapshots:push, plak die hier en trek de oude in.
            </Alert>
          )}
          {save.isError && <Alert>{(save.error as Error).message}</Alert>}
          {save.isSuccess && !dirty && <Alert kind="success">Bewaard.</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              disabled={test.isPending || !url.trim()}
              onClick={() => test.mutate({ url: url.trim(), api_key: key.trim() })}
            >
              {test.isPending ? "Testen…" : "Verbinding testen"}
            </Button>
            <Button
              variant="secondary"
              disabled={
                !dirty || save.isPending || badStarts.length > 0 || badHosts.length > 0
              }
              onClick={() =>
                save.mutate(
                  {
                    enabled,
                    url: url.trim(),
                    api_key: key.trim(),
                    skip: words,
                    extra_paths: paths,
                    start_paths: parseStarts(starts),
                    host_paths: parseHosts(hosts),
                  },
                  { onSuccess: () => setKey("") },
                )
              }
            >
              Bewaren
            </Button>
            <Button
              disabled={!st.enabled || dirty || sync.isPending}
              onClick={() => sync.mutate(undefined)}
            >
              {sync.isPending ? "Bezig…" : "Nu ophalen"}
            </Button>
          </div>
          {sync.isError && <Alert>{(sync.error as Error).message}</Alert>}
          {sync.data?.round && (
            <Alert kind={sync.data.round.fout ? "error" : "success"}>
              {roundText(sync.data.round)}
            </Alert>
          )}
          {test.isError && <Alert>{(test.error as Error).message}</Alert>}
          {test.data && (
            <Alert kind={!test.data.ok ? "error" : test.data.broad ? "info" : "success"}>
              {test.data.detail}
            </Alert>
          )}
        </div>
      )}
      {v.last_round && (
        <p className="text-xs text-slate-500" data-testid="cssthema-last-round">
          Laatste ronde <When v={v.last_round.at} />, duurde{" "}
          {(v.last_round.ms / 1000).toLocaleString("nl-BE", { maximumFractionDigits: 1 })} s.{" "}
          {roundText(v.last_round.counts).replace(/^Klaar: /, "")}
        </p>
      )}
      {v.next && (
        <p className="text-xs text-slate-500" data-testid="cssthema-next">
          {nextText(v.next)}
        </p>
      )}
      {(v.old_agents?.length ?? 0) > 0 && (
        <Alert kind="info">
          {v.old_agents!.length} hosts wachten op een nieuwere agent (protocol 58 of hoger):{" "}
          {[...new Set(v.old_agents!.map((a) => `${a.node} (${a.protocol})`))].join(", ")}. Werk ze
          bij via Nodes → Agents bijwerken. Hosts:{" "}
          {v.old_agents!
            .slice(0, 8)
            .map((a) => a.domain)
            .join(", ")}
          {v.old_agents!.length > 8 ? ", …" : ""}.
        </Alert>
      )}
      {v.waiting > 0 && (
        <p className="text-xs text-slate-500">
          {v.waiting} hosts met een dienst op een node zijn nog niet gedaan; dat
          gebeurt in de volgende rondes (20 per ronde van vijf minuten).
        </p>
      )}
      <Pages pages={v.pages} admin={admin && st.enabled} base={st.url} settings={st} />
    </div>
  );
}

// Statusfilter boven de tabel; "uit" zijn hosts die je uitzette.
const filters = [
  ["alle", "Alle"],
  ["fout", "Fout"],
  ["overgeslagen", "Overgeslagen"],
  ["uit", "Uit"],
] as const;
type Filter = (typeof filters)[number][0];

function matches(p: CssthemaPage, f: Filter) {
  if (f === "alle") return true;
  if (f === "uit") return !!p.off;
  return !p.off && p.status === f;
}

// cssthemaHref linkt naar Services in cssthema, gefilterd op deze host.
function cssthemaHref(base: string, domain: string) {
  const q = new URLSearchParams({ q: domain, filter: "clusterforge" });
  return `${base}/services?${q}`;
}

/** Zoekt (zonder hoofdletters) in host, pagina, pad, node, app, status en foutmelding. */
function searchMatches(p: CssthemaPage, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [p.domain, p.page, p.path, p.node, p.app, p.status, p.detail].some((v) =>
    (v ?? "").toLowerCase().includes(q),
  );
}

function Pages({
  pages,
  admin,
  base,
  settings,
}: {
  pages: CssthemaPage[];
  admin: boolean;
  base: string;
  settings: CssthemaSettings;
}) {
  const sync = useSyncCssthema();
  const save = useSaveCssthema();
  const [picked, setFilter] = useState<Filter>("alle");
  // Is de laatste fout opgelost, dan valt het filter terug op alle.
  const filter = pages.some((p) => matches(p, picked)) ? picked : "alle";
  const [query, setQuery] = useState("");
  const shown = pages.filter((p) => matches(p, filter) && searchMatches(p, query));
  // Een host aan of uit: de rest van de koppeling blijft zoals bewaard.
  const toggle = (hostID: number, off: boolean) =>
    save.mutate({
      enabled: settings.enabled,
      url: settings.url,
      api_key: "",
      skip: settings.skip,
      extra_paths: settings.extra_paths,
      skip_hosts: off
        ? [...settings.skip_hosts, hostID]
        : settings.skip_hosts.filter((id) => id !== hostID),
    });
  if (pages.length === 0) {
    return <p className="text-slate-500">Nog geen pagina&apos;s opgehaald.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label="Filter op stand">
        {filters.map(([f, label]) => {
          const n = pages.filter((p) => matches(p, f)).length;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              disabled={f !== "alle" && n === 0}
              onClick={() => setFilter(f)}
              className={`rounded border px-2 py-0.5 text-xs disabled:opacity-40 ${
                filter === f
                  ? "border-sky-600 bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                  : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400"
              }`}
            >
              {label} ({n})
            </button>
          );
        })}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek op host, pad, node of status"
          aria-label="Zoek in de pagina's"
          className="ml-2 min-w-[12rem] flex-1 rounded border border-slate-200 bg-transparent px-2 py-0.5 text-xs dark:border-slate-700"
        />
        <button
          type="button"
          onClick={() => downloadCsv(shown)}
          className="ml-auto rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400"
        >
          ⬇ CSV
        </button>
      </div>
      <table className="w-full text-left text-xs">
        <thead className="text-slate-500">
          <tr>
            <th className="py-1 pr-3">Host</th>
            <th className="py-1 pr-3">App</th>
            <th className="py-1 pr-3">Node</th>
            <th className="py-1 pr-3">Stand</th>
            <th className="py-1 pr-3">Gecontroleerd</th>
            <th className="py-1 pr-3">Verstuurd</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr
              key={`${p.host_id}:${p.page}`}
              className="border-t border-slate-100 align-top dark:border-slate-800"
            >
              <td className="py-1.5 pr-3 font-mono">
                {base && p.snapshot_id ? (
                  <a
                    href={cssthemaHref(base, p.domain)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-700 hover:underline dark:text-sky-400"
                    title="Open deze dienst in cssthema"
                  >
                    {p.domain}
                  </a>
                ) : (
                  p.domain
                )}
                <span className="text-slate-400">
                  {p.path !== "/" ? p.path : ""}
                </span>
                {p.host_id < 0 && (
                  <span
                    className="ml-1 text-xs text-slate-400"
                    title="Herkende webdienst zonder proxy host in NPM"
                    data-testid="cssthema-unpublished"
                  >
                    (geen proxy host)
                  </span>
                )}
              </td>
              <td className="py-1.5 pr-3">
                {p.app || "–"}{" "}
                {p.version && (
                  <span className="text-slate-500">{p.version}</span>
                )}
              </td>
              <td className="py-1.5 pr-3">{p.node}</td>
              <td className="py-1.5 pr-3">
                {p.off ? (
                  <Badge tone="slate">uit</Badge>
                ) : (
                  <Badge tone={tone[p.status as keyof typeof tone] ?? "slate"}>
                    {p.status}
                  </Badge>
                )}
                {p.failing_since && (
                  <span className="ml-1 text-slate-500">
                    · begon <When v={p.failing_since} />
                  </span>
                )}
                {p.detail && (
                  <div className="mt-1 max-w-md text-slate-500">{p.detail}</div>
                )}
              </td>
              <td className="py-1.5 pr-3 whitespace-nowrap">
                <When v={p.checked_at} />
              </td>
              <td className="py-1.5 pr-3 whitespace-nowrap">
                <When v={p.sent_at} />
              </td>
              <td className="py-1.5">
                {admin && (
                  <div className="flex gap-1">
                    {!p.off && (
                      <Button
                        variant="secondary"
                        disabled={sync.isPending}
                        title="Deze pagina opnieuw ophalen"
                        onClick={() => sync.mutate({ hostIds: [p.host_id], page: p.page })}
                      >
                        Opnieuw
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      disabled={save.isPending}
                      title={
                        p.off
                          ? "Deze host weer naar cssthema sturen"
                          : "Deze host niet meer ophalen (de snapshot in cssthema blijft)"
                      }
                      onClick={() => toggle(p.host_id, !p.off)}
                    >
                      {p.off ? "Aanzetten" : "Uitzetten"}
                    </Button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && (
        <p className="py-2 text-slate-500">Geen pagina&apos;s die passen bij deze zoekterm.</p>
      )}
      {sync.isError && <Alert>{(sync.error as Error).message}</Alert>}
      {sync.data?.round && (
        <Alert kind={sync.data.round.fout ? "error" : "success"}>
          {roundText(sync.data.round)}
        </Alert>
      )}
      {save.isError && <Alert>{(save.error as Error).message}</Alert>}
    </div>
  );
}
