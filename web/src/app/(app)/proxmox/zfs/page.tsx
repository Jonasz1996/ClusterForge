"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  Empty,
  formatBytes,
  QueryState,
  tableClass,
  tdClass,
  thClass,
} from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import type { components } from "@/lib/api/schema";
import { useIsAdmin } from "@/lib/inventory";
import { call } from "@/lib/replace";

// Bugs 7/12 punt 2 (plugin zfs): de dnode-limiet van de ARC per
// Proxmox-host. Met veel CT's en Docker-lagen is de standaard van 10% te
// laag; dan draait arc_prune continu. ClusterForge meet elke host, zet de
// gekozen limiet live en in /etc/modprobe.d/zfs.conf en geeft een alarm als
// arc_prune de CPU opeet. Volgt internal/zfstune.

type ZfsView = components["schemas"]["ZfsView"];
type ZfsHost = components["schemas"]["ZfsHost"];

const timeFmt = new Intl.DateTimeFormat("nl-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function HostRow({
  h,
  view,
  isAdmin,
  onMsg,
}: {
  h: ZfsHost;
  view: ZfsView;
  isAdmin: boolean;
  onMsg: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [pct, setPct] = useState(
    String(h.mode === "manual" && h.desired ? h.desired : view.recommended),
  );
  const set = useMutation({
    mutationFn: (mode: ZfsHost["mode"]) =>
      call<ZfsHost>("PUT", `/zfs/hosts/${h.node_id}`, {
        mode,
        dnode_limit_percent: Number(pct),
      }),
    onSuccess: (r) => {
      onMsg(
        r.mode === "manual"
          ? `${h.hostname}: limiet ${pct}% gekozen; ClusterForge past hem nu toe.`
          : r.mode === "auto"
            ? `${h.hostname}: weer automatisch (minstens ${view.recommended}%).`
            : `${h.hostname}: ClusterForge meet alleen nog.`,
      );
      void qc.invalidateQueries({ queryKey: ["zfs"] });
      setTimeout(
        () => void qc.invalidateQueries({ queryKey: ["zfs"] }),
        15_000,
      );
    },
    onError: (e) => onMsg(String(e)),
  });
  const over = h.dnode_limit > 0 && h.dnode_size > h.dnode_limit;
  const modeText = h.mode === "auto" ? "automatisch" : "eigen waarde";
  return (
    <tr>
      <td className={tdClass}>
        <Link
          href={`/nodes/detail?id=${h.node_id}`}
          className="hover:underline"
        >
          {h.hostname}
        </Link>
        {!h.online && (
          <span className="block text-xs text-slate-500">offline</span>
        )}
      </td>
      <td className={tdClass + " tabular-nums"}>
        {!h.measured_at ? (
          <span className="text-slate-400">
            {h.error || "nog niet gemeten"}
          </span>
        ) : !h.zfs ? (
          <span className="text-slate-400">geen ZFS</span>
        ) : (
          <>
            {h.current}%
            <span className="block text-xs text-slate-500">
              {h.configured == null
                ? "niet in modprobe.d (na herstart 10%)"
                : `modprobe.d: ${h.configured}%`}
            </span>
          </>
        )}
      </td>
      <td className={tdClass + " tabular-nums"}>
        {h.zfs && h.measured_at && (
          <>
            <span
              className={
                over ? "font-medium text-red-700 dark:text-red-300" : ""
              }
            >
              {formatBytes(h.dnode_size)} / {formatBytes(h.dnode_limit)}
            </span>
            <span className="block text-xs text-slate-500">
              ARC {formatBytes(h.arc_size)}
            </span>
          </>
        )}
      </td>
      <td className={tdClass + " tabular-nums"}>
        {h.zfs &&
          h.measured_at &&
          (h.prune_cpu >= view.prune_alarm_pct ? (
            <Badge tone="red">{h.prune_cpu.toFixed(0)}%</Badge>
          ) : (
            `${h.prune_cpu.toFixed(0)}%`
          ))}
        {h.alarm && (
          <span className="block text-xs text-red-700 dark:text-red-300">
            {h.alarm}
          </span>
        )}
      </td>
      <td className={tdClass}>
        {h.mode === "off" ? (
          <span className="text-slate-500">alleen meten</span>
        ) : h.desired == null ? (
          <span className="text-slate-500">{modeText}</span>
        ) : (
          <Badge tone={h.pending ? "amber" : "green"}>
            {h.pending
              ? `${h.desired}% wordt toegepast`
              : `${modeText}: ${h.desired}%`}
          </Badge>
        )}
        {h.applied_at && (
          <span className="block text-xs text-slate-500">
            toegepast {timeFmt.format(new Date(h.applied_at))}
          </span>
        )}
        {h.error && h.measured_at && (
          <span className="block text-xs text-red-700 dark:text-red-300">
            {h.error}
          </span>
        )}
      </td>
      {isAdmin && (
        <td className={tdClass}>
          {h.zfs && (
            <span className="flex flex-wrap items-center gap-2">
              <Input
                aria-label={`dnode-limiet voor ${h.hostname}`}
                type="number"
                min={view.min}
                max={view.max}
                value={pct}
                onChange={(e) => setPct(e.target.value)}
                className="w-20"
              />
              <Button
                variant="secondary"
                disabled={set.isPending}
                onClick={() => set.mutate("manual")}
              >
                Instellen
              </Button>
              {h.mode !== "auto" && (
                <Button
                  variant="ghost"
                  disabled={set.isPending}
                  onClick={() => set.mutate("auto")}
                >
                  Automatisch
                </Button>
              )}
              {h.mode !== "off" && (
                <Button
                  variant="ghost"
                  disabled={set.isPending}
                  onClick={() => set.mutate("off")}
                >
                  Alleen meten
                </Button>
              )}
            </span>
          )}
        </td>
      )}
    </tr>
  );
}

export default function ZfsPage() {
  const isAdmin = useIsAdmin();
  const [msg, setMsg] = useState("");
  const q = useQuery({
    queryKey: ["zfs"],
    queryFn: () => call<ZfsView>("GET", "/zfs"),
    refetchInterval: 60_000,
  });
  const v = q.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="ZFS-instellingen"
        description="De ARC van ZFS houdt metadata van bestanden (dnodes) bij tot een limiet: zfs_arc_dnode_limit_percent van de ARC. Met veel CT's en Docker-lagen is de standaard van 10% te laag; dan draait arc_prune continu en eet het de CPU van de host op. Elke host met ZFS krijgt automatisch minstens de aangeraden limiet (nooit lager dan wat er staat): live en in /etc/modprobe.d/zfs.conf, met een nieuwe initramfs als / op ZFS staat, en terug als hij later afwijkt. Per host kun je een eigen waarde instellen of alleen meten."
      />
      {msg && <Alert kind="info">{msg}</Alert>}
      <Card>
        <QueryState q={q}>
          {!v || v.hosts.length === 0 ? (
            <Empty>Geen Proxmox-hosts met een agent.</Empty>
          ) : (
            <div className="relative -mx-4 overflow-x-auto sm:mx-0">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Host</th>
                    <th className={thClass}>dnode-limiet</th>
                    <th className={thClass}>dnode-cache</th>
                    <th className={thClass}>arc_prune</th>
                    <th className={thClass}>ClusterForge</th>
                    {isAdmin && <th className={thClass}>Limiet (%)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {v.hosts.map((h) => (
                    <HostRow
                      key={h.node_id}
                      h={h}
                      view={v}
                      isAdmin={isAdmin}
                      onMsg={setMsg}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {v && (
            <p className="mt-3 text-xs text-slate-500">
              ClusterForge meet om de {v.every_minutes} minuten. Aangeraden:{" "}
              {v.recommended}%. Een alarm komt als arc_prune in twee metingen na
              elkaar meer dan {v.prune_alarm_pct}% CPU gebruikt, of als de
              dnode-cache boven zijn limiet zit.
            </p>
          )}
        </QueryState>
      </Card>
    </div>
  );
}
