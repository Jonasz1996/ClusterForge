"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  Empty,
  QueryState,
  tableClass,
  tdClass,
  thClass,
} from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import type { components } from "@/lib/api/schema";
import { useIsAdmin } from "@/lib/inventory";
import { call } from "@/lib/replace";

// Plugin seaweed-controle (Jonas 8/12): 32 bestanden in het media-SeaweedFS
// misten chunks op alle kopieën. Elke week een read-only volume.fsck per
// cluster en elke 5 min het journal van weed mount. Volgt
// internal/seaweedcheck; ClusterForge wist of herstelt nooit zelf iets.

type View = components["schemas"]["SeaweedCheckView"];
type Cluster = components["schemas"]["SeaweedCheckCluster"];
type Run = components["schemas"]["SeaweedFsckRun"];

const timeFmt = new Intl.DateTimeFormat("nl-BE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const days = [
  "zondag",
  "maandag",
  "dinsdag",
  "woensdag",
  "donderdag",
  "vrijdag",
  "zaterdag",
];

const triggerLabel: Record<Run["trigger"], string> = {
  schedule: "wekelijks",
  manual: "met de hand",
  mount_restart: "na harde herstart van de mount",
};

function StateBadge({ r }: { r: Run }) {
  switch (r.state) {
    case "running":
      return <Badge tone="blue">loopt</Badge>;
    case "clean":
      return <Badge tone="green">in orde</Badge>;
    case "failed":
      return <Badge tone="amber">mislukt</Badge>;
    default:
      return r.lost > 0 ? (
        <Badge tone="red">{r.lost} kapot</Badge>
      ) : (
        <Badge tone="amber">{r.partial} onvolledig</Badge>
      );
  }
}

function Files({ runId }: { runId: string }) {
  const q = useQuery({
    queryKey: ["seaweed-check", "run", runId],
    queryFn: () => call<Run>("GET", `/seaweed-check/runs/${runId}`),
  });
  const r = q.data;
  return (
    <QueryState q={q}>
      {r && r.files.length === 0 ? (
        <Empty>Geen bestanden met ontbrekende chunks.</Empty>
      ) : (
        r && (
          <div className="relative -mx-4 overflow-x-auto sm:mx-0">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>Bestand (pad in de filer)</th>
                  <th className={thClass}>Kopieën</th>
                  <th className={thClass}>Volumes</th>
                  <th className={thClass}>Ontbreekt op</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {r.files.map((f) => (
                  <tr key={f.path}>
                    <td className={`${tdClass} font-mono text-xs break-all`}>
                      {f.path}
                    </td>
                    <td className={tdClass}>
                      {f.all_copies ? (
                        <Badge tone="red">alle kopieën</Badge>
                      ) : (
                        <Badge tone="amber">deel</Badge>
                      )}
                      {f.volume_gone && (
                        <span className="block text-xs text-slate-500">
                          volume bestaat niet meer
                        </span>
                      )}
                    </td>
                    <td className={`${tdClass} text-xs`}>
                      {f.volumes.join(", ")}
                    </td>
                    <td className={`${tdClass} text-xs`}>
                      {f.nodes.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {r.lost + r.partial > r.files.length && (
              <p className="mt-2 text-xs text-slate-500">
                Alleen de eerste {r.files.length} van {r.lost + r.partial}{" "}
                bestanden staan hier.
              </p>
            )}
          </div>
        )
      )}
      {r?.error && <Alert kind="error">{r.error}</Alert>}
      {r?.output && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-slate-500">
            Uitvoer van weed (zonder de paden)
          </summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-50 p-2 text-xs dark:bg-slate-950">
            {r.output}
          </pre>
        </details>
      )}
    </QueryState>
  );
}

function ClusterCard({
  c,
  isAdmin,
  onMsg,
}: {
  c: Cluster;
  isAdmin: boolean;
  onMsg: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(c.last?.id ?? null);
  const run = useMutation({
    mutationFn: () =>
      call<{ id: string }>(
        "POST",
        `/seaweed-check/clusters/${c.cluster_id}/fsck`,
      ),
    onSuccess: () => {
      onMsg(
        `${c.name}: de controle loopt (read-only). Dat kan lang duren bij veel bestanden.`,
      );
      void qc.invalidateQueries({ queryKey: ["seaweed-check"] });
    },
    onError: (e) => onMsg(String(e)),
  });
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          {c.name}
          {c.running && <Badge tone="blue">controle loopt</Badge>}
          {c.last && <StateBadge r={c.last} />}
        </span>
      }
    >
      <div className="space-y-4">
        {c.notices.map((n) => (
          <Alert key={n.text} kind={n.level === "crit" ? "error" : "info"}>
            {n.text}
          </Alert>
        ))}
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>
            Controle op {c.fsck_node || "geen node met een master online"} ·
            volgende {timeFmt.format(new Date(c.next_run))}
          </span>
          {c.versions.length > 0 && (
            <span>· SeaweedFS {c.versions.join(", ")}</span>
          )}
          {isAdmin && (
            <Button
              variant="secondary"
              disabled={c.running || run.isPending}
              onClick={() => run.mutate()}
            >
              Nu controleren
            </Button>
          )}
        </div>

        <div className="relative -mx-4 overflow-x-auto sm:mx-0">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Node</th>
                <th className={thClass}>Rollen</th>
                <th className={thClass}>weed mount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {c.nodes.map((n) => (
                <tr key={n.node_id}>
                  <td className={tdClass}>
                    <Link
                      href={`/nodes/detail?id=${n.node_id}`}
                      className="hover:underline"
                    >
                      {n.hostname}
                    </Link>
                    <span className="block text-xs text-slate-500">
                      {n.version || "versie onbekend"}
                      {n.leader && " · leider"}
                      {!n.online && " · offline"}
                    </span>
                  </td>
                  <td className={`${tdClass} text-xs`}>{n.roles.join(", ")}</td>
                  <td className={tdClass}>
                    {!n.mount ? (
                      <span className="text-slate-400">geen</span>
                    ) : !n.mount.measure ? (
                      <span className="text-xs text-slate-400">
                        {n.mount.error || "nog niet gemeten"}
                      </span>
                    ) : (
                      <>
                        {n.mount.storm ? (
                          <Badge tone="red">404-storm</Badge>
                        ) : n.mount.measure.lines > 0 ? (
                          <Badge tone="amber">
                            {n.mount.measure.lines} keer 404
                          </Badge>
                        ) : (
                          <Badge tone="green">geen 404</Badge>
                        )}
                        <span className="block text-xs text-slate-500">
                          {n.mount.unit} · {n.mount.measure.restarts} harde
                          herstarts
                          {n.mount.measure.result &&
                          n.mount.measure.result !== "success"
                            ? ` (laatste: ${n.mount.measure.result})`
                            : ""}
                        </span>
                        {n.mount.measure.top.length > 0 && (
                          <span className="block font-mono text-xs text-slate-500">
                            {n.mount.measure.top
                              .map((t) => `${t.fid} (${t.count}x)`)
                              .join(", ")}
                          </span>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {c.runs.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Controles</h3>
            <ul className="space-y-1 text-sm">
              {c.runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <StateBadge r={r} />
                  <span>{timeFmt.format(new Date(r.started_at))}</span>
                  <span className="text-xs text-slate-500">
                    {triggerLabel[r.trigger]} · {r.hostname}
                  </span>
                  {r.state !== "running" && (
                    <button
                      type="button"
                      className="text-xs text-brand-700 underline dark:text-sky-300"
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                    >
                      {open === r.id ? "verbergen" : "bestanden"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {open && <Files runId={open} />}
      </div>
    </Card>
  );
}

export default function SeaweedCheckPage() {
  const isAdmin = useIsAdmin();
  const [msg, setMsg] = useState("");
  const q = useQuery({
    queryKey: ["seaweed-check"],
    queryFn: () => call<View>("GET", "/seaweed-check"),
    refetchInterval: 60_000,
  });
  const v = q.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="SeaweedFS-controle"
        description={
          v
            ? `Elke ${days[v.weekday]} om ${v.hour}:00 zoekt ClusterForge per SeaweedFS-cluster met een read-only volume.fsck naar bestanden in de filer waarvan chunks in de volumes ontbreken. Ontbreekt een chunk op alle kopieën, dan is het bestand kapot (lezen geeft EIO). Elke 5 minuten leest ClusterForge het journal van weed mount: ${v.storm_lines} of meer keer een chunk niet gevonden in ${v.storm_window_min} minuten is een alarm, en een harde herstart van de mount (OOM, kill) geeft een extra controle. ClusterForge wist of herstelt nooit zelf iets: geen purge en geen reallyDelete. Laat de app een kapot bestand opnieuw maken of zet het terug uit een back-up.`
            : undefined
        }
      />
      {msg && <Alert kind="info">{msg}</Alert>}
      <QueryState q={q}>
        {!v || v.clusters.length === 0 ? (
          <Card>
            <Empty>Geen nodes met SeaweedFS.</Empty>
          </Card>
        ) : (
          v.clusters.map((c) => (
            <ClusterCard
              key={c.cluster_id}
              c={c}
              isAdmin={isAdmin}
              onMsg={setMsg}
            />
          ))
        )}
      </QueryState>
    </div>
  );
}
