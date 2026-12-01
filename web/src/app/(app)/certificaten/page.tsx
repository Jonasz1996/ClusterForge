"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EnvBadge, Empty, QueryState, ago, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Badge, Card, Input, PageHeader, Select, cx } from "@/components/ui";
import { ProbeCard } from "@/components/certificates/ProbeCard";
import { useCertificates, type CertificateItem, type CertificateStatus } from "@/lib/certificates";
import { useIsAdmin } from "@/lib/inventory";

// Certificaten (module 18): alles wat ClusterForge kent in één lijst, eerst
// wat het eerst verloopt. De agents vinden de servercertificaten op de
// nodes; NPM en Proxmox komen uit wat ClusterForge laatst las.

const statusInfo: Record<CertificateStatus, { label: string; tone: "red" | "amber" | "green" | "slate" }> = {
  expired: { label: "Verlopen", tone: "red" },
  urgent: { label: "Binnen 7 dagen", tone: "red" },
  soon: { label: "Binnen 30 dagen", tone: "amber" },
  ok: { label: "In orde", tone: "green" },
  unknown: { label: "Onbekend", tone: "slate" },
};

const sourceLabel: Record<CertificateItem["source"], string> = {
  node: "Node",
  npm: "Proxy (NPM)",
  proxmox: "Proxmox",
};

const order: CertificateStatus[] = ["expired", "urgent", "soon", "ok", "unknown"];

function leftText(c: CertificateItem) {
  if (!c.not_after) return "geen vervaldatum bekend";
  if (c.days < 0) return `${-c.days === 1 ? "1 dag" : `${-c.days} dagen`} geleden verlopen`;
  if (c.days === 0) return "verloopt vandaag";
  return `nog ${c.days === 1 ? "1 dag" : `${c.days} dagen`}`;
}

function advice(c: CertificateItem) {
  if (c.status === "ok" || c.status === "unknown") return null;
  if (c.lets_encrypt) {
    return c.source === "npm"
      ? "Vernieuwt normaal vanzelf in NPM. Gebeurt dat niet, kijk dan bij Proxy hosts of de DNS- of HTTP-uitdaging nog werkt."
      : "Vernieuwt normaal vanzelf (certbot of acme.sh op de node). Kijk of de timer draait: systemctl list-timers | grep -i -e certbot -e acme";
  }
  if (c.self_signed) return "Zelfondertekend: maak een nieuw met dezelfde naam en herstart de dienst die het gebruikt.";
  return "Vraag een nieuw certificaat aan bij de uitgever en zet het op dezelfde plek.";
}

export default function CertificatesPage() {
  const q = useCertificates();
  const isAdmin = useIsAdmin();
  const [status, setStatus] = useState<"" | CertificateStatus | "attention">("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const items = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (q.data?.items ?? []).filter(
      (c) =>
        (!status ||
          (status === "attention" ? ["expired", "urgent", "soon"].includes(c.status) : c.status === status)) &&
        (!source || c.source === source) &&
        (!s ||
          [c.name, c.where, c.issuer, c.path, c.cluster?.name ?? "", ...c.dns_names, ...c.used_by].some((x) =>
            x.toLowerCase().includes(s),
          )),
    );
  }, [q.data, status, source, search]);
  const counts = q.data?.counts;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Certificaten"
        description="Alle certificaten die ClusterForge kent: op de nodes (gevonden door de agent), in Nginx Proxy Manager en van de Proxmox-koppelingen. Eerst wat het eerst verloopt."
      />
      <QueryState q={q}>
        {counts && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {order.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatus(status === k ? "" : k)}
                aria-pressed={status === k}
                className={cx(
                  "rounded-lg border bg-white p-3 text-left shadow-xs dark:bg-slate-900",
                  status === k ? "border-brand-500 ring-2 ring-brand-500/30" : "border-slate-200 dark:border-slate-800",
                )}
              >
                <div className="text-2xl font-semibold tabular-nums">{counts[k]}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">{statusInfo[k].label}</div>
              </button>
            ))}
          </div>
        )}
        <Card title="Lijst">
          <div className="mb-3 flex flex-wrap gap-2">
            <Input
              className="w-full sm:w-64"
              placeholder="Zoek naam, node, cluster, host…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Zoeken"
            />
            <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
              <option value="">Alle statussen</option>
              <option value="attention">Vraagt aandacht (binnen 30 dagen)</option>
              {order.map((k) => (
                <option key={k} value={k}>
                  {statusInfo[k].label}
                </option>
              ))}
            </Select>
            <Select className="w-auto" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Bron">
              <option value="">Alle bronnen</option>
              {Object.entries(sourceLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          {items.length === 0 ? (
            <Empty>
              {q.data?.items.length
                ? "Geen certificaten met dit filter."
                : "ClusterForge kent nog geen certificaten. De agent zoekt ze in /etc/ssl, /etc/nginx, /etc/letsencrypt en de mappen van de databases; NPM verschijnt na het lezen bij Publicatie."}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>Status</th>
                    <th className={thClass}>Certificaat</th>
                    <th className={thClass}>Waar</th>
                    <th className={thClass}>Uitgever</th>
                    <th className={thClass}>Vervalt</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((c, i) => (
                    <Row key={`${c.source}-${c.where}-${c.path}-${c.name}-${i}`} c={c} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {isAdmin && <ProbeCard />}
      </QueryState>
    </div>
  );
}

function Row({ c }: { c: CertificateItem }) {
  const extra = c.dns_names.filter((d) => d !== c.name);
  const tip = advice(c);
  return (
    <tr className="border-b border-slate-100 last:border-0 dark:border-slate-800">
      <td className={tdClass}>
        <Badge tone={statusInfo[c.status].tone}>{statusInfo[c.status].label}</Badge>
      </td>
      <td className={cx(tdClass, "min-w-0")}>
        <div className="font-medium break-all">{c.name || "(zonder naam)"}</div>
        {extra.length > 0 && <div className="text-xs break-all text-slate-500">ook {extra.join(", ")}</div>}
        {c.path && <div className="font-mono text-xs break-all text-slate-500">{c.path}</div>}
        {c.used_by.length > 0 && (
          <div className="text-xs text-slate-500">
            gebruikt door {c.used_by.length === 1 ? c.used_by[0] : `${c.used_by.length} proxy hosts: ${c.used_by.join(", ")}`}
          </div>
        )}
        {tip && <div className="mt-1 text-xs text-amber-800 dark:text-amber-300">{tip}</div>}
      </td>
      <td className={tdClass}>
        <div className="text-xs text-slate-500">{sourceLabel[c.source]}</div>
        <Link href={c.link} className="text-brand-600 hover:underline dark:text-sky-300">
          {c.where || "—"}
        </Link>
        {c.cluster && (
          <div className="mt-0.5 flex items-center gap-1 text-xs">
            <Link href={`/clusters/detail?id=${c.cluster.id}`} className="text-slate-600 hover:underline dark:text-slate-400">
              {c.cluster.name}
            </Link>
            <EnvBadge env={c.cluster.environment} />
          </div>
        )}
      </td>
      <td className={tdClass}>
        <div>{c.issuer || "—"}</div>
        <div className="flex flex-wrap gap-1">
          {c.lets_encrypt && <Badge tone="blue">Let&apos;s Encrypt</Badge>}
          {c.self_signed && <Badge>Zelfondertekend</Badge>}
        </div>
      </td>
      <td className={cx(tdClass, "whitespace-nowrap")}>
        {c.not_after && <div>{new Date(c.not_after).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric" })}</div>}
        <div className="text-xs text-slate-500">{leftText(c)}</div>
        {c.seen_at && <div className="text-xs text-slate-400">gelezen {ago(c.seen_at)}</div>}
      </td>
    </tr>
  );
}
