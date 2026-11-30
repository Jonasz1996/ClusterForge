"use client";

import { useState } from "react";
import { RestartService } from "@/components/RestartService";
import { Badge, Button, Card } from "@/components/ui";
import type { components } from "@/lib/api/schema";

// StuckCard toont wat op een node vastzit in de kernel (testronde 30/11,
// punt 10 en 11): processen in D-state met waarop ze wachten, en
// FUSE-mounts die niet antwoorden. Op een Proxmox-host staat er de knop
// pvestatd herstarten bij (het Herstarten-venster vraagt bevestiging).

type Stuck = components["schemas"]["StuckFacts"];
type Proc = NonNullable<Stuck["processes"]>[number];

function cause(p: Proc): string {
  const w = (p.wchan ?? "").toLowerCase();
  if (w === "request_wait_answer" || w.startsWith("fuse_")) return "FUSE-mount";
  if (p.comm === "iscsiadm" || w.includes("iscsi")) return "iSCSI";
  if (w.includes("nfs") || w.startsWith("rpc_")) return "NFS";
  if (w.includes("zfs") || w.startsWith("zio_") || w.startsWith("txg_") || w.startsWith("cv_")) return "ZFS";
  if (w.startsWith("io_schedule") || w.startsWith("blk_") || w.includes("jbd2") || w.includes("wait_on_page") || w.includes("folio_wait"))
    return "schijf";
  return "onbekend";
}

const fmt = new Intl.DateTimeFormat("nl-BE", { dateStyle: "short", timeStyle: "short" });

export function StuckCard({ nodeId, stuck, pveHost, isAdmin }: { nodeId: string; stuck: Stuck; pveHost: boolean; isAdmin: boolean }) {
  const [unit, setUnit] = useState<string | null>(null);
  const procs = stuck.processes ?? [];
  const mounts = stuck.mounts ?? [];
  if (procs.length === 0 && mounts.length === 0) return null;
  return (
    <Card title="Vast in de kernel">
      <div className="space-y-3 text-sm">
        <p className="text-slate-500">
          Processen in D-state wachten op iets in de kernel en zijn niet te doden. Ze komen pas los als dat waarop ze wachten weer antwoordt.
        </p>
        {mounts.map((m) => (
          <div key={m.path} className="flex flex-wrap items-center gap-2">
            <Badge tone="red">mount antwoordt niet</Badge>
            <span className="font-mono">{m.path}</span>
            <span className="text-xs text-slate-500">
              {m.fstype}, sinds {fmt.format(new Date(m.since))}
              {m.unit ? `, dienst ${m.unit}` : m.container ? `, container ${m.container}` : ""}
            </span>
            {isAdmin && m.unit && (
              <Button variant="secondary" className="ml-auto px-2 py-1 text-xs" onClick={() => setUnit(m.unit!)}>
                Mount herstarten
              </Button>
            )}
          </div>
        ))}
        {procs.length > 0 && (
          <div className="relative -mx-4 overflow-x-auto sm:mx-0">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Proces</th>
                  <th className="py-1 pr-3">Wacht op</th>
                  <th className="py-1 pr-3">Van</th>
                  <th className="py-1">Sinds</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {procs.map((p) => (
                  <tr key={p.pid}>
                    <td className="py-1 pr-3">
                      {p.comm} <span className="text-xs text-slate-500">({p.pid})</span>
                    </td>
                    <td className="py-1 pr-3">
                      {cause(p)} {p.wchan && <span className="font-mono text-xs text-slate-500">{p.wchan}</span>}
                    </td>
                    <td className="py-1 pr-3 text-xs">{p.unit || p.container || "–"}</td>
                    <td className="py-1 text-xs whitespace-nowrap">{fmt.format(new Date(p.since))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(stuck.more ?? 0) > 0 && <p className="mt-1 text-xs text-slate-500">… en nog {stuck.more}.</p>}
          </div>
        )}
        {pveHost && isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setUnit("pvestatd")}>
              pvestatd herstarten
            </Button>
            <span className="text-xs text-slate-500">
              Maakt een grijze node in Proxmox weer groen, zolang de nieuwe pvestatd niet op hetzelfde blijft wachten.
            </span>
          </div>
        )}
      </div>
      {unit && <RestartService unit={unit} nodeIds={[nodeId]} onClose={() => setUnit(null)} />}
    </Card>
  );
}
