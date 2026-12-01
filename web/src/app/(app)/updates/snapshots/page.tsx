"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Empty, QueryState, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { useMe } from "@/lib/auth";
import { formatWhen } from "@/lib/docs";
import { call } from "@/lib/replace";

// Update-snapshots (backlog 3): wat het update-venster vóór een update in
// Proxmox vastlegde. ClusterForge verwijdert ze nooit vanzelf; hier ruim je
// ze op, na bevestiging.

type Snap = {
  id: string;
  node_id: string;
  hostname: string;
  cluster: string;
  host: string;
  type: string;
  vmid: number;
  name: string;
  job_id: string | null;
  taken_at: string;
  rolled_back_at: string | null;
};

const linkClass = "text-brand-600 hover:underline dark:text-sky-300";
const OLD_DAYS = 14;

export default function UpdateSnapshotsPage() {
  const admin = useMe().data?.user.role === "admin";
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["update-snapshots"], queryFn: () => call<{ snapshots: Snap[] }>("GET", "/update-snapshots") });
  const [sel, setSel] = useState<string[]>([]);
  // Backlog 279: per cluster bekijken.
  const [cluster, setCluster] = useState("");
  const del = useMutation({
    mutationFn: (ids: string[]) => call<{ job_ids: string[]; failed: string[] }>("POST", "/update-snapshots/delete", { ids }),
    onSuccess: () => {
      setSel([]);
      void qc.invalidateQueries({ queryKey: ["update-snapshots"] });
    },
  });
  // Backlog 270: met de hand terugzetten, na bevestiging.
  const back = useMutation({
    mutationFn: (id: string) => call<{ id: string }>("POST", `/update-snapshots/${id}/rollback`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["update-snapshots"] }),
  });
  const rollback = async (s: Snap) => {
    const ok = await askConfirm(`${s.hostname} terugzetten naar snapshot ${s.name}?`, {
      danger: true,
      confirmLabel: "Terugzetten",
      what: (
        <>
          {s.type === "lxc" ? "CT" : "VM"} {s.vmid} op {s.host} gaat terug naar de stand van {formatWhen(s.taken_at)} en start daarna weer. Alles wat
          er sindsdien op die node veranderde, is weg; data op een andere node of in een gedeelde database niet.
        </>
      ),
      undo: "Wil je terug naar nu, neem dan eerst zelf een snapshot in Proxmox. De snapshot zelf blijft staan.",
    });
    if (ok) back.mutate(s.id);
  };
  const all = q.data?.snapshots ?? [];
  const clusters = [...new Set(all.map((s) => s.cluster))].sort((a, b) => a.localeCompare(b));
  const list = cluster === "" ? all : all.filter((s) => (cluster === "-" ? s.cluster === "" : s.cluster === cluster));
  // Backlog 279: alle snapshots van dezelfde taak (een Toepassen of een update).
  const ofJob = (s: Snap) => (s.job_id ? all.filter((x) => x.job_id === s.job_id) : [s]);
  const old = list.filter((s) => q.dataUpdatedAt - new Date(s.taken_at).getTime() > OLD_DAYS * 86_400_000);
  const toggle = (id: string) => setSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  const remove = async (ids: string[]) => {
    const picked = list.filter((s) => ids.includes(s.id));
    const ok = await askConfirm(`${picked.length === 1 ? "Deze snapshot" : `Deze ${picked.length} snapshots`} verwijderen in Proxmox?`, {
      danger: true,
      confirmLabel: "Verwijderen",
      what: (
        <ul className="list-disc pl-5">
          {picked.map((s) => (
            <li key={s.id}>
              {s.hostname} ({s.vmid}): {s.name}
            </li>
          ))}
        </ul>
      ),
      undo: "Een verwijderde snapshot kun je niet terughalen; daarna kun je die update niet meer terugdraaien.",
    });
    if (ok) del.mutate(ids.slice(0, 50));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Update-snapshots"
        description="De snapshots die ClusterForge in Proxmox nam vóór een update of vóór Toepassen van een recept. Terugzetten zet de gast terug en start hem. ClusterForge verwijdert ze nooit vanzelf; een oude snapshot neemt steeds meer ruimte in, dus ruim ze op als de update goed is."
      />
      {del.data && (
        <Alert kind={del.data.failed.length > 0 ? "error" : "success"}>
          {del.data.job_ids.length > 0 && <>Verwijderen gestart ({del.data.job_ids.length} {del.data.job_ids.length === 1 ? "taak" : "taken"}). </>}
          {del.data.failed.length > 0 && <>Niet gelukt: {del.data.failed.join("; ")}</>}
        </Alert>
      )}
      {back.data && (
        <Alert kind="success">
          Terugzetten gestart.{" "}
          <Link href={`/taken/detail?id=${back.data.id}`} className={linkClass}>
            Volg de taak
          </Link>
          .
        </Alert>
      )}
      {back.error && <Alert>{back.error instanceof Error ? back.error.message : "Terugzetten mislukte"}</Alert>}
      {del.error && <Alert>{del.error instanceof Error ? del.error.message : "Verwijderen mislukte"}</Alert>}
      <QueryState q={q}>
        {all.length > 0 && clusters.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="snap-cluster" className="text-slate-600 dark:text-slate-400">
              Cluster
            </label>
            <select
              id="snap-cluster"
              className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
              value={cluster}
              onChange={(e) => {
                setCluster(e.target.value);
                setSel([]);
              }}
            >
              <option value="">Alle ({all.length})</option>
              {clusters.map((c) => (
                <option key={c || "-"} value={c || "-"}>
                  {c || "Zonder cluster"} ({all.filter((s) => s.cluster === c).length})
                </option>
              ))}
            </select>
          </div>
        )}
        {list.length === 0 ? (
          <Empty>
            Er staan geen update-snapshots. Zet ze aan bij <Link href="/updates" className={linkClass}>Updates → Automatisch</Link> of vink
            &quot;Eerst een snapshot&quot; aan bij Bijwerken.
          </Empty>
        ) : (
          <Card
            title={`${list.length} ${list.length === 1 ? "snapshot" : "snapshots"}${old.length > 0 ? `, ${old.length} ouder dan ${OLD_DAYS} dagen` : ""}`}
          >
            {admin && (
              <div className="mb-3 flex flex-wrap gap-2">
                <Button variant="danger" disabled={sel.length === 0 || del.isPending} onClick={() => void remove(sel)}>
                  Gekozen verwijderen…
                </Button>
                {old.length > 0 && (
                  <Button variant="secondary" disabled={del.isPending} onClick={() => setSel(old.map((s) => s.id))}>
                    Kies alles ouder dan {OLD_DAYS} dagen
                  </Button>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead className="border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    {admin && <th className={thClass} aria-label="Kiezen" />}
                    <th className={thClass}>Node</th>
                    <th className={thClass}>Gast</th>
                    <th className={thClass}>Snapshot</th>
                    <th className={thClass}>Genomen</th>
                    <th className={thClass}>Stand</th>
                    {admin && <th className={thClass} aria-label="Acties" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.map((s) => (
                    <tr key={s.id}>
                      {admin && (
                        <td className={tdClass}>
                          <input type="checkbox" aria-label={`${s.name} kiezen`} checked={sel.includes(s.id)} onChange={() => toggle(s.id)} />
                        </td>
                      )}
                      <td className={tdClass}>
                        <Link href={`/nodes/detail?id=${s.node_id}`} className={linkClass}>
                          {s.hostname}
                        </Link>
                        {s.cluster && <span className="block text-xs text-slate-500">{s.cluster}</span>}
                      </td>
                      <td className={tdClass}>
                        {s.type === "lxc" ? "CT" : "VM"} {s.vmid}
                        <span className="block text-xs text-slate-500">op {s.host}</span>
                      </td>
                      <td className={`${tdClass} font-mono text-xs`}>{s.name}</td>
                      <td className={tdClass}>
                        {s.job_id ? (
                          <Link href={`/taken/detail?id=${s.job_id}`} className={linkClass}>
                            {formatWhen(s.taken_at)}
                          </Link>
                        ) : (
                          formatWhen(s.taken_at)
                        )}
                      </td>
                      <td className={tdClass}>
                        {s.rolled_back_at ? (
                          <Badge tone="amber">teruggedraaid {formatWhen(s.rolled_back_at)}</Badge>
                        ) : old.includes(s) ? (
                          <Badge tone="amber">oud</Badge>
                        ) : (
                          <Badge tone="slate">bewaard</Badge>
                        )}
                      </td>
                      {admin && (
                        <td className={tdClass}>
                          <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" disabled={back.isPending} onClick={() => void rollback(s)}>
                              Terugzetten…
                            </Button>
                            {ofJob(s).length > 1 && (
                              <Button variant="secondary" disabled={del.isPending} onClick={() => void remove(ofJob(s).map((x) => x.id))}>
                                Alles van deze taak verwijderen… ({ofJob(s).length})
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </QueryState>
    </div>
  );
}
