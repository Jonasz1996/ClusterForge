"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Empty, formatBytes, QueryState, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { timeFmt } from "@/components/pbs/bits";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { call } from "@/lib/replace";

// Testronde 30/11, punt 8: back-ups van gasten die in geen enkele gekoppelde
// Proxmox meer bestaan. ClusterForge stelt ze alleen voor; niets is
// aangevinkt en verwijderen vraagt een bevestiging. Wat prune nog wil
// houden of een tag zoals "archief" heeft, staat er niet bij. Beschermde
// snapshots blijven altijd staan.

type Orphan = {
  server_id: string;
  server: string;
  store: string;
  ns: string;
  backup_type: string;
  backup_id: string;
  count: number;
  last: string;
  comment?: string;
  protected: number;
  keep_days: number;
  size_bytes: number;
};

type Orphans = {
  at: string;
  items: Orphan[];
  skipped: { server: string; store: string; ns: string; backup_type: string; backup_id: string; why: string }[];
  connections: number;
  tags: string[];
  errors: string[];
};

const key = (o: Orphan) => [o.server_id, o.store, o.ns, o.backup_type, o.backup_id].join("|");
const typeLabel: Record<string, string> = { vm: "VM", ct: "CT" };

export default function PbsOrphansPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["pbs-orphans"], queryFn: () => call<Orphans>("GET", "/pbs-orphans") });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const chosen = items.filter((o) => picked.has(key(o)));
  const del = useMutation({
    mutationFn: (list: Orphan[]) =>
      call<{ job_ids: string[] }>("POST", "/pbs-orphans/delete", {
        items: list.map((o) => ({ server_id: o.server_id, store: o.store, ns: o.ns, backup_type: o.backup_type, backup_id: o.backup_id })),
      }),
    onSuccess: (r) => {
      setMsg(`${r.job_ids.length} ${r.job_ids.length === 1 ? "taak" : "taken"} gestart; zie Taken voor het verloop.`);
      setPicked(new Set());
      void qc.invalidateQueries({ queryKey: ["pbs-orphans"] });
    },
    onError: (e) => setMsg(String(e)),
  });
  const toggle = (o: Orphan) => {
    const next = new Set(picked);
    if (next.has(key(o))) next.delete(key(o));
    else next.add(key(o));
    setPicked(next);
  };
  const onDelete = async () => {
    const size = chosen.reduce((n, o) => n + o.size_bytes, 0);
    const prot = chosen.reduce((n, o) => n + o.protected, 0);
    const ok = await askConfirm(
      `${chosen.length} ${chosen.length === 1 ? "groep" : "groepen"} met verweesde back-ups verwijderen (${formatBytes(size)})?`,
      {
        title: "Verweesde back-ups verwijderen",
        confirmLabel: "Verwijderen",
        what: `${chosen.map((o) => `${typeLabel[o.backup_type] ?? o.backup_type} ${o.backup_id} (${o.store})`).join(", ")}. De ruimte komt pas vrij na de volgende garbage collection.${prot ? ` ${prot} beschermde snapshot${prot === 1 ? "" : "s"} blijven staan.` : ""}`,
        undo: "Nee: weg is weg. Twijfel je, zet dan eerst een notitie met 'archief' op de groep in Inhoud.",
      },
    );
    if (ok) del.mutate(chosen);
  };
  return (
    <div className="space-y-6">
      <PageHeader
        title="Verweesde back-ups"
        description="Back-ups van VM's en containers die in geen enkele gekoppelde Proxmox meer bestaan. Alleen wat ouder is dan de bewaartermijn van de prune-jobs en geen tag zoals 'archief' heeft. Niets gaat vanzelf weg: vink aan en bevestig."
      />
      <Card>
        <div className="space-y-4">
          {msg && <Alert kind="info">{msg}</Alert>}
          {(q.data?.errors ?? []).map((e) => (
            <Alert key={e} kind="error">
              {e}
            </Alert>
          ))}
          <p className="text-sm text-slate-500">
            Een VMID telt als bestaand als hij in een gekoppelde Proxmox staat ({q.data?.connections ?? 0} gekoppeld). Staat een Proxmox-cluster niet
            in ClusterForge, dan lijken zijn back-ups hier verweesd: kijk dat eerst na bij{" "}
            <Link href="/proxmox" className="underline">
              Proxmox
            </Link>
            . Tags die uitsluiten: {(q.data?.tags ?? []).join(", ")}.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" disabled={q.isFetching} onClick={() => void q.refetch()}>
              {q.isFetching ? "Lezen…" : "Opnieuw lezen"}
            </Button>
            <Button variant="danger" disabled={chosen.length === 0 || del.isPending} onClick={onDelete}>
              Aangevinkte verwijderen{chosen.length ? ` (${chosen.length})` : ""}
            </Button>
            <span className="ml-auto text-xs text-slate-500">{q.data ? `Gelezen ${timeFmt.format(new Date(q.data.at))}` : ""}</span>
          </div>
          <QueryState q={q}>
            {items.length === 0 ? (
              <Empty>Geen verweesde back-ups.</Empty>
            ) : (
              <div className="relative -mx-4 overflow-x-auto sm:mx-0">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={thClass}>
                        <span className="sr-only">Kiezen</span>
                      </th>
                      <th className={thClass}>Gast</th>
                      <th className={thClass}>Waar</th>
                      <th className={thClass}>Snapshots</th>
                      <th className={thClass}>Nieuwste</th>
                      <th className={thClass}>Grootte</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((o) => (
                      <tr key={key(o)}>
                        <td className={tdClass}>
                          <input type="checkbox" aria-label={`${o.backup_type}/${o.backup_id} kiezen`} checked={picked.has(key(o))} onChange={() => toggle(o)} />
                        </td>
                        <td className={tdClass}>
                          {typeLabel[o.backup_type] ?? o.backup_type} {o.backup_id}
                          {o.comment && <span className="block text-xs text-slate-500">{o.comment}</span>}
                        </td>
                        <td className={tdClass}>
                          {o.server} · {o.store}
                          {o.ns ? ` · ${o.ns}` : ""}
                        </td>
                        <td className={tdClass}>
                          {o.count}
                          {o.protected > 0 && (
                            <span className="ml-2">
                              <Badge tone="blue">{o.protected} beschermd</Badge>
                            </span>
                          )}
                        </td>
                        <td className={tdClass} title={`bewaartermijn ${o.keep_days} dagen`}>
                          {timeFmt.format(new Date(o.last))}
                        </td>
                        <td className={tdClass}>{formatBytes(o.size_bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(q.data?.skipped ?? []).length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-slate-500">Zonder gast maar niet voorgesteld ({q.data?.skipped.length})</summary>
                <ul className="mt-2 space-y-1">
                  {q.data?.skipped.map((s) => (
                    <li key={[s.server, s.store, s.ns, s.backup_type, s.backup_id].join("|")}>
                      {typeLabel[s.backup_type] ?? s.backup_type} {s.backup_id} ({s.store}): {s.why}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </QueryState>
        </div>
      </Card>
    </div>
  );
}
