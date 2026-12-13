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

// Bug 8/12 (plugin docker-subnetten): Docker gaf op jbogaertmedia een
// compose-netwerk 192.168.16.0/20, en de node routeerde VLAN 25/30 via die
// bridge. ClusterForge zet default-address-pools buiten 192.168 in
// daemon.json, ruimt ongebruikte bridges in 192.168 op en maakt gebruikte
// opnieuw in een vrij subnet. Volgt internal/dockernet.

type View = components["schemas"]["DockerSubnetsView"];
type Node = components["schemas"]["DockerSubnetsNode"];

const timeFmt = new Intl.DateTimeFormat("nl-BE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function NodeRow({
  n,
  isAdmin,
  onMsg,
}: {
  n: Node;
  isAdmin: boolean;
  onMsg: (m: string) => void;
}) {
  const qc = useQueryClient();
  const later = () => {
    void qc.invalidateQueries({ queryKey: ["docker-subnets"] });
    setTimeout(
      () => void qc.invalidateQueries({ queryKey: ["docker-subnets"] }),
      20_000,
    );
  };
  const restart = useMutation({
    mutationFn: () =>
      call<void>("POST", `/docker-subnets/nodes/${n.node_id}/restart`),
    onSuccess: () => {
      onMsg(
        `${n.hostname}: Docker herstart nu; de containers die draaiden, start ClusterForge daarna weer.`,
      );
      later();
    },
    onError: (e) => onMsg(String(e)),
  });
  const check = useMutation({
    mutationFn: () =>
      call<void>("POST", `/docker-subnets/check?node=${n.node_id}`),
    onSuccess: () => {
      onMsg(`${n.hostname}: wordt nagekeken.`);
      later();
    },
    onError: (e) => onMsg(String(e)),
  });
  return (
    <tr>
      <td className={tdClass}>
        <Link
          href={`/nodes/detail?id=${n.node_id}`}
          className="hover:underline"
        >
          {n.hostname}
        </Link>
        <span className="block text-xs text-slate-500">
          {n.cluster || "geen cluster"}
          {!n.online && " · offline"}
        </span>
      </td>
      <td className={tdClass}>
        {n.skipped ? (
          <span className="text-slate-400">{n.skipped}</span>
        ) : !n.measured_at ? (
          <span className="text-slate-400">
            {n.error || "nog niet nagekeken"}
          </span>
        ) : !n.docker ? (
          <span className="text-slate-400">geen Docker</span>
        ) : n.pools_ok ? (
          <>
            <Badge tone="green">in orde</Badge>
            <span className="block text-xs text-slate-500">
              {n.pools.join(", ")}
            </span>
          </>
        ) : (
          <Badge tone="amber">wordt gezet</Badge>
        )}
      </td>
      <td className={tdClass}>
        {n.docker && n.measured_at && (
          <>
            {n.restart_needed ? (
              <Badge tone="amber">herstart nodig</Badge>
            ) : (
              <span className="text-slate-500">actief</span>
            )}
            <span className="block text-xs text-slate-500">
              {n.running} containers
              {n.live_restore ? " · live-restore" : ""}
            </span>
            {n.restart_needed && n.restart_at && (
              <span className="block text-xs text-slate-500">
                gepland {timeFmt.format(new Date(n.restart_at))} ({n.window})
              </span>
            )}
          </>
        )}
      </td>
      <td className={tdClass}>
        {n.conflicts.length === 0 ? (
          n.measured_at && n.docker ? (
            <span className="text-slate-500">geen ({n.networks} bridges)</span>
          ) : null
        ) : (
          <ul className="space-y-1">
            {n.conflicts.map((c) => (
              <li key={c.id}>
                <Badge tone="red">{c.subnets.join(" ")}</Badge>{" "}
                <span className="font-mono text-xs">{c.name}</span>
                <span className="block text-xs text-slate-500">
                  {c.all} containers ({c.running} draaien)
                </span>
              </li>
            ))}
          </ul>
        )}
        {n.alarm && (
          <span className="block text-xs text-red-700 dark:text-red-300">
            {n.alarm}
          </span>
        )}
        {n.error && n.measured_at && (
          <span className="block text-xs text-red-700 dark:text-red-300">
            {n.error}
          </span>
        )}
      </td>
      <td className={tdClass + " text-xs text-slate-600 dark:text-slate-300"}>
        {n.actions.slice(0, 3).map((a, i) => (
          <span key={i} className="block">
            {a}
          </span>
        ))}
      </td>
      {isAdmin && (
        <td className={tdClass}>
          <span className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              disabled={check.isPending || !n.online}
              onClick={() => check.mutate()}
            >
              Nakijken
            </Button>
            {n.restart_needed && (
              <Button
                variant="secondary"
                disabled={restart.isPending || !n.online}
                onClick={() => {
                  if (
                    window.confirm(
                      `Docker op ${n.hostname} nu herstarten? ${n.live_restore ? "Met live-restore blijven de containers draaien." : `De ${n.running} containers stoppen even; ClusterForge start ze daarna weer.`}`,
                    )
                  )
                    restart.mutate();
                }}
              >
                Docker nu herstarten
              </Button>
            )}
          </span>
        </td>
      )}
    </tr>
  );
}

export default function DockerSubnetsPage() {
  const isAdmin = useIsAdmin();
  const [msg, setMsg] = useState("");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["docker-subnets"],
    queryFn: () => call<View>("GET", "/docker-subnets"),
    refetchInterval: 60_000,
  });
  const all = useMutation({
    mutationFn: () => call<void>("POST", "/docker-subnets/check"),
    onSuccess: () => {
      setMsg("Alle nodes worden nagekeken.");
      setTimeout(
        () => void qc.invalidateQueries({ queryKey: ["docker-subnets"] }),
        30_000,
      );
    },
    onError: (e) => setMsg(String(e)),
  });
  const v = q.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Docker-subnetten"
        description="Docker mag nooit een subnet in 192.168.0.0/16 geven: dan routeert de node dat deel van het LAN (de VLAN's) via een bridge in plaats van via de gateway. ClusterForge zet op elke node met Docker default-address-pools buiten 192.168 in /etc/docker/daemon.json (samengevoegd met wat er staat, met een kopie vooraf), ruimt ongebruikte bridges in 192.168 op en maakt gebruikte opnieuw in een vrij subnet, met dezelfde naam, labels en aliassen. De nieuwe pools gelden na een herstart van Docker: die gebeurt meteen als er geen containers draaien of live-restore aan staat, anders in het updatevenster van het cluster of met de knop."
        actions={
          isAdmin ? (
            <Button
              variant="secondary"
              disabled={all.isPending}
              onClick={() => all.mutate()}
            >
              Alles nakijken
            </Button>
          ) : undefined
        }
      />
      {msg && <Alert kind="info">{msg}</Alert>}
      <Card>
        <QueryState q={q}>
          {!v || v.nodes.length === 0 ? (
            <Empty>Geen nodes met Docker.</Empty>
          ) : (
            <div className="relative -mx-4 overflow-x-auto sm:mx-0">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Node</th>
                    <th className={thClass}>daemon.json</th>
                    <th className={thClass}>Docker</th>
                    <th className={thClass}>Netwerken in 192.168</th>
                    <th className={thClass}>Laatst hersteld</th>
                    {isAdmin && <th className={thClass} />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {v.nodes.map((n) => (
                    <NodeRow
                      key={n.node_id}
                      n={n}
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
              Pool: {v.pool} in /{v.pool_size}&apos;s. Vaste subnetten
              (GPU-helpers van het mediaplatform) komen uit {v.reserved}.
              ClusterForge kijkt om de {v.every_minutes} minuten.
            </p>
          )}
        </QueryState>
      </Card>
    </div>
  );
}
