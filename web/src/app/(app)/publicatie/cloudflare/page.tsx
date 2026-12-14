"use client";

import { useState } from "react";
import { toast } from "@/components/Toast";
import { tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { useMe } from "@/lib/auth";
import {
  useCloudflare,
  useCloudflareFix,
  useCloudflareRefresh,
  useCloudflareSave,
  type CfRecord,
  type CfRealIP,
  type CfView,
} from "@/lib/cloudflare";

const when = (s?: string) =>
  s ? new Date(s).toLocaleString("nl-BE") : "nog niet";
const errText = (e: unknown, d: string) =>
  e instanceof ApiError ? e.message : d;

const recBadge: Record<
  CfRecord["state"],
  { text: string; tone: "green" | "red" | "amber" | "slate" }
> = {
  ok: { text: "proxied", tone: "green" },
  not_proxied: { text: "zonder oranje wolk", tone: "red" },
  missing: { text: "geen record", tone: "red" },
  conflict: { text: "zelf doen", tone: "amber" },
  error: { text: "fout", tone: "amber" },
  outside: { text: "buiten de zone", tone: "slate" },
  tls_low: { text: "TLS te laag", tone: "red" },
};

const ripBadge: Record<
  CfRealIP["state"],
  { text: string; tone: "green" | "red" | "amber" | "slate" }
> = {
  ok: { text: "gezet", tone: "green" },
  skip: { text: "geen NPM", tone: "slate" },
  error: { text: "fout", tone: "red" },
  offline: { text: "offline", tone: "amber" },
  pending: { text: "nog niet", tone: "slate" },
};

export default function CloudflarePage() {
  const q = useCloudflare();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Cloudflare"
        description="Sinds 13/12 laat de firewall WAN 80/443 naar NPM alleen toe vanaf Cloudflare (alias Cloudflare_IPs). Een app gaat dus alleen online via een proxied naam (oranje wolk). Publiceren maakt of controleert dat record eerst; mislukt het, dan verandert er niets in NPM. NPM vertrouwt alleen de reeksen van Cloudflare (elke dag opgehaald) en haalt het echte client-IP uit CF-Connecting-IP: NPM, zijn logs, CrowdSec en de apps zien zo het echte IP. RustDesk, TURN en torrent blijven rechtstreeks."
      />
      {q.isError && <Alert>{(q.error as Error).message}</Alert>}
      {q.data && <Body v={q.data} />}
    </div>
  );
}

function Body({ v }: { v: CfView }) {
  const admin = useMe().data?.user.role === "admin";
  const refresh = useCloudflareRefresh();
  const fix = useCloudflareFix();
  const bad = v.records.filter(
    (r) =>
      r.state === "not_proxied" ||
      r.state === "missing" ||
      r.state === "tls_low",
  ).length;
  return (
    <>
      {v.notes.map((n) => (
        <Alert key={n} kind="info">
          {n}
        </Alert>
      ))}
      <Card title={`Gepubliceerde namen (${v.records.length})`}>
        {admin && (
          <div className="mb-3 flex gap-2">
            <Button
              variant="secondary"
              disabled={refresh.isPending}
              onClick={() =>
                refresh.mutate(undefined, {
                  onError: (e) =>
                    toast(errText(e, "Nakijken mislukte."), "error"),
                })
              }
            >
              Nu nakijken
            </Button>
            {bad > 0 && (
              <Button
                disabled={fix.isPending}
                onClick={() =>
                  fix.mutate(undefined, {
                    onSuccess: () =>
                      toast(
                        "Oranje wolk gezet waar hij ontbrak, minimum TLS 1.2.",
                      ),
                    onError: (e) =>
                      toast(errText(e, "Proxied zetten mislukte."), "error"),
                  })
                }
              >
                {bad} herstellen
              </Button>
            )}
          </div>
        )}
        <p className="mb-2 text-xs text-slate-500">
          Laatst nagekeken: {when(v.records_at)} (elke 6 uur, alleen lezen).
        </p>
        {v.records.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nog niets nagekeken (een API-token is nodig).
          </p>
        ) : (
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Naam</th>
                <th className={thClass}>Stand</th>
                <th className={thClass}>Record</th>
                <th className={thClass}>Uitleg</th>
              </tr>
            </thead>
            <tbody>
              {v.records.map((r) => (
                <tr key={r.name}>
                  <td className={tdClass}>{r.name}</td>
                  <td className={tdClass}>
                    <Badge tone={recBadge[r.state]?.tone ?? "slate"}>
                      {recBadge[r.state]?.text ?? r.state}
                    </Badge>
                  </td>
                  <td className={tdClass}>
                    {r.type ? `${r.type} ${r.content}` : ""}
                  </td>
                  <td className={tdClass}>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Echt client-IP in NPM (real_ip)">
        <p className="mb-2 text-sm text-slate-500">
          In /data/nginx/custom/server_proxy.conf op elke node van NPM, tussen
          markeringen (de rest van het bestand blijft). Na het schrijven nginx
          -t in de container; faalt dat, dan staat de vorige inhoud terug. Een
          CF-Connecting-IP van een ander adres dan Cloudflare telt niet.
        </p>
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Node</th>
              <th className={thClass}>Stand</th>
              <th className={thClass}>Actueel</th>
              <th className={thClass}>Gecontroleerd</th>
              <th className={thClass}>Uitleg</th>
            </tr>
          </thead>
          <tbody>
            {v.realip.map((r) => (
              <tr key={r.node_id}>
                <td className={tdClass}>{r.hostname}</td>
                <td className={tdClass}>
                  <Badge tone={ripBadge[r.state]?.tone ?? "slate"}>
                    {ripBadge[r.state]?.text ?? r.state}
                  </Badge>
                </td>
                <td className={tdClass}>{r.current ? "ja" : "nee"}</td>
                <td className={tdClass}>{when(r.checked_at)}</td>
                <td className={tdClass}>{r.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-slate-500">
            Reeksen van Cloudflare: {v.ranges.v4.length} IPv4,{" "}
            {v.ranges.v6.length} IPv6 (
            {v.ranges.fallback
              ? "ingebouwde lijst"
              : `opgehaald ${when(v.ranges.fetched_at)}`}
            ){v.ranges.error ? `; ${v.ranges.error}` : ""}
          </summary>
          <pre className="mt-2 overflow-x-auto rounded bg-slate-50 p-2 text-xs dark:bg-slate-900">
            {v.conf}
          </pre>
        </details>
      </Card>
      <Settings v={v} admin={admin} />
    </>
  );
}

function Settings({ v, admin }: { v: CfView; admin: boolean }) {
  const s = v.settings;
  const save = useCloudflareSave();
  const [zone, setZone] = useState(s.zone);
  const [target, setTarget] = useState(s.record_target);
  const [realip, setRealip] = useState(s.realip);
  const [token, setToken] = useState("");
  const send = (clear: boolean) =>
    save.mutate(
      {
        zone: zone.trim(),
        record_target: target.trim(),
        realip,
        token: token.trim() || undefined,
        clear_token: clear,
      },
      {
        onSuccess: () => {
          setToken("");
          toast("Bewaard.");
        },
        onError: (e) => toast(errText(e, "Bewaren mislukte."), "error"),
      },
    );
  return (
    <Card title="Instellingen">
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-slate-500">
            Zone in Cloudflare (leeg = het domein van de publicatie:{" "}
            {s.effective_zone || "niet ingevuld"})
          </span>
          <Input
            value={zone}
            disabled={!admin}
            onChange={(e) => setZone(e.target.value)}
            placeholder={s.effective_zone}
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">
            Doel van nieuwe records (leeg = CNAME naar de zone zelf; een IP
            geeft een A-record)
          </span>
          <Input
            value={target}
            disabled={!admin}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={s.effective_zone}
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">
            API-token (
            {s.has_token
              ? "ingevuld; leeg laten = ongewijzigd"
              : "nog niet ingevuld"}
            ). Rechten: Zone: DNS: Edit en Zone: Zone: Read op de zone.
          </span>
          <Input
            type="password"
            autoComplete="off"
            value={token}
            disabled={!admin}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 self-end">
          <input
            type="checkbox"
            checked={realip}
            disabled={!admin}
            onChange={(e) => setRealip(e.target.checked)}
          />{" "}
          real_ip van Cloudflare op de NPM-nodes
        </label>
      </div>
      {admin && (
        <div className="mt-3 flex gap-2">
          <Button disabled={save.isPending} onClick={() => send(false)}>
            Bewaren
          </Button>
          {s.has_token && (
            <Button
              variant="secondary"
              disabled={save.isPending}
              onClick={() => send(true)}
            >
              Token weghalen
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
