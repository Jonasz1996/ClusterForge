"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import type { useCallRunner } from "@/components/pve/bits";
import { FormModal } from "@/components/pve/guest/common";
import { Alert, Field, Input, Select } from "@/components/ui";
import { backupStores, type PveBackupJob, type PveResource } from "@/lib/pve";
import { call } from "@/lib/replace";

// Testronde 30/11, punt 14: back-up-overlap. Twee nodes van hetzelfde
// cluster op verschillende Proxmox-hosts die tegelijk een back-up krijgen,
// staan tegelijk onder druk of (stop/pauze) tegelijk stil. Deze kaart toont
// wat ClusterForge de laatste week zag en wat de jobs nu plannen; "Clusterleden
// gespreid plannen" maakt per node een eigen job op een ander uur en haalt
// die nodes uit de bestaande jobs, na één bevestiging. Volgt
// internal/httpapi/backup_overlap.go.

type Overlap = { cluster_id: string; cluster_name: string; environment: string; nodes: [string, string]; count: number; last: string };
type Member = { hostname: string; connection_id: string; vmid: number; pve_node: string };
type PlanCluster = { id: string; name: string; environment: string; members: Member[] };
type Plan = { overlaps: Overlap[]; clusters: PlanCluster[]; window_minutes: number };

const timeFmt = new Intl.DateTimeFormat("nl-BE", { weekday: "short", hour: "2-digit", minute: "2-digit" });

export function useBackupPlan() {
  return useQuery({ queryKey: ["backup-plan"], queryFn: () => call<Plan>("GET", "/backup-plan"), staleTime: 60_000 });
}

// hereMembers: de leden die als gast in dit datacenter staan.
function hereMembers(c: PlanCluster, res: PveResource[]) {
  return c.members.filter((m) => res.some((r) => (r.type === "lxc" || r.type === "qemu") && r.vmid === m.vmid && r.node === m.pve_node));
}

// inJob zegt of een job deze gast meeneemt.
function inJob(j: PveBackupJob, vmid: number, node: string) {
  if (j.enabled === 0 || (j.node && j.node !== node)) return false;
  const list = (s?: string) => (s ?? "").split(",").filter(Boolean);
  if (j.all) return !list(j.exclude).includes(String(vmid));
  return list(j.vmid).includes(String(vmid));
}

const norm = (s?: string) => (s ?? "").trim().replace(/^0(\d):/, "$1:");

// plannedOverlaps: clusters waarvan twee leden op verschillende hosts in
// jobs met hetzelfde schema zitten.
function plannedOverlaps(clusters: PlanCluster[], res: PveResource[], jobs: PveBackupJob[]) {
  const out: string[] = [];
  for (const c of clusters) {
    const bySchedule = new Map<string, Member[]>();
    for (const m of hereMembers(c, res)) {
      for (const j of jobs) {
        if (!inJob(j, m.vmid, m.pve_node)) continue;
        const k = norm(j.schedule);
        const l = bySchedule.get(k) ?? [];
        if (!l.includes(m)) l.push(m);
        bySchedule.set(k, l);
      }
    }
    for (const [sched, ms] of bySchedule) {
      if (new Set(ms.map((m) => m.pve_node)).size > 1) out.push(`${c.name}: ${ms.map((m) => m.hostname).join(", ")} om ${sched || "?"}`);
    }
  }
  return out;
}

export function BackupOverlapAlert({ res, jobs }: { res: PveResource[]; jobs: PveBackupJob[] }) {
  const plan = useBackupPlan();
  if (!plan.data) return null;
  const here = plan.data.clusters.filter((c) => hereMembers(c, res).length > 1);
  const names = new Set(here.map((c) => c.id));
  const seen = plan.data.overlaps.filter((o) => names.has(o.cluster_id));
  const planned = plannedOverlaps(here, res, jobs);
  if (seen.length === 0 && planned.length === 0) return null;
  return (
    <Alert kind="error">
      <p className="font-medium">Clusterleden krijgen tegelijk een back-up</p>
      {planned.length > 0 && <p>Volgens de jobs: {planned.join("; ")}.</p>}
      {seen.length > 0 && (
        <p>
          Deze week gezien (binnen {plan.data.window_minutes} minuten van elkaar):{" "}
          {seen.map((o) => `${o.cluster_name}: ${o.nodes.join(" en ")} (${o.count}×, laatst ${timeFmt.format(new Date(o.last))})`).join("; ")}.
        </p>
      )}
      <p className="mt-1 text-sm">Spreid ze met Clusterleden gespreid plannen: elke node een eigen job op een ander uur.</p>
    </Alert>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
function addMinutes(hhmm: string, min: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

export function SpreadDialog({
  res,
  jobs,
  run,
  pending,
  onClose,
}: {
  res: PveResource[];
  jobs: PveBackupJob[];
  run: ReturnType<typeof useCallRunner>["run"];
  pending: boolean;
  onClose: () => void;
}) {
  const plan = useBackupPlan();
  const clusters = (plan.data?.clusters ?? []).filter((c) => hereMembers(c, res).length > 1);
  const stores = backupStores(res);
  const [clusterId, setClusterId] = useState("");
  const [storage, setStorage] = useState((stores.find((s) => s.shared) ?? stores[0])?.storage ?? "");
  const [start, setStart] = useState("01:00");
  const [gap, setGap] = useState(60);
  const [mode, setMode] = useState("snapshot");
  const c = clusters.find((x) => x.id === clusterId) ?? clusters[0];
  const members = c ? hereMembers(c, res).sort((a, b) => a.hostname.localeCompare(b.hostname)) : [];
  const steps = members.map((m, i) => ({ m, at: addMinutes(start, i * gap) }));
  // Bestaande jobs die deze leden nu meenemen: alle-jobs krijgen ze bij
  // exclude, lijst-jobs verliezen ze; een lijst die leeg zou worden, blijft
  // zoals hij is (zet die zelf uit).
  const changes: { job: PveBackupJob; params: Record<string, string>; text: string }[] = [];
  const untouched: string[] = [];
  for (const j of jobs) {
    const hit = members.filter((m) => inJob(j, m.vmid, m.pve_node));
    if (hit.length === 0) continue;
    const ids = hit.map((m) => String(m.vmid));
    const label = j.comment || j.id;
    if (j.all) {
      const ex = [...new Set([...(j.exclude ?? "").split(",").filter(Boolean), ...ids])];
      changes.push({ job: j, params: { exclude: ex.join(",") }, text: `${label}: ${hit.map((m) => m.hostname).join(", ")} overslaan` });
    } else if (j.vmid) {
      const left = j.vmid.split(",").filter((v) => v && !ids.includes(v));
      if (left.length === 0) untouched.push(`${label} bevat alleen deze nodes; zet hem zelf uit of verwijder hem`);
      else changes.push({ job: j, params: { vmid: left.join(",") }, text: `${label}: ${hit.map((m) => m.hostname).join(", ")} eruit` });
    } else untouched.push(`${label} neemt een pool mee; haal de nodes zelf uit de pool`);
  }
  const error = !c
    ? "Geen cluster met twee of meer nodes in dit datacenter."
    : !/^\d{1,2}:\d{2}$/.test(start)
      ? "Geef een begintijd zoals 01:00."
      : !storage
        ? "Kies een storage."
        : gap < 15 || gap > 360
          ? "De tussentijd ligt tussen 15 en 360 minuten."
          : null;
  const submit = async () => {
    if (!c) return;
    const ok = await askConfirm(`Back-ups van ${c.name} spreiden over ${steps.length} jobs?`, {
      title: "Clusterleden gespreid plannen",
      confirmLabel: "Plannen",
      what: (
        <>
          <span className="block">Nieuwe jobs: {steps.map((s) => `${s.m.hostname} om ${s.at}`).join(", ")} (naar {storage}, {mode}).</span>
          {changes.length > 0 && <span className="block">Aanpassen: {changes.map((x) => x.text).join("; ")}.</span>}
          {untouched.length > 0 && <span className="block">Niet aangepast: {untouched.join("; ")}.</span>}
        </>
      ),
      undo: "Ja: de nieuwe jobs kun je verwijderen en de oude weer aanpassen; bestaande back-ups blijven staan.",
    });
    if (!ok) return;
    for (const s of steps) {
      const p: Record<string, string> = {
        schedule: s.at,
        storage,
        mode,
        vmid: String(s.m.vmid),
        enabled: "1",
        comment: `ClusterForge ${c.name} ${s.m.hostname}`,
        "notes-template": "{{guestname}}",
        "prune-backups": "keep-daily=7,keep-weekly=4,keep-monthly=3",
      };
      if (!/pbs/.test(stores.find((x) => x.storage === storage)?.type ?? "")) p.compress = "zstd";
      if (!(await run({ method: "create", path: "/cluster/backup", params: p }))) return;
    }
    for (const x of changes) {
      if (!(await run({ method: "set", path: `/cluster/backup/${x.job.id}`, params: x.params }))) return;
    }
    onClose();
  };
  return (
    <FormModal title="Clusterleden gespreid plannen" onClose={onClose} onSubmit={() => void submit()} submitLabel="Plannen…" disabled={pending || !plan.data} error={error} wide>
      <p className="text-sm text-slate-500">
        Elke node van het cluster krijgt een eigen back-upjob, telkens een tussentijd later, zodat er nooit twee tegelijk lopen. De nodes gaan uit de bestaande jobs
        (overslaan of uit de lijst), zodat ze geen dubbele back-up krijgen. Je bevestigt het hele plan eerst.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cluster" htmlFor="sp-c">
          <Select id="sp-c" value={c?.id ?? ""} onChange={(e) => setClusterId(e.target.value)}>
            {clusters.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.environment === "prod" ? " (prod)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Naar" htmlFor="sp-st">
          <Select id="sp-st" value={storage} onChange={(e) => setStorage(e.target.value)}>
            {stores.map((s) => (
              <option key={`${s.node}/${s.storage}`} value={s.storage}>
                {s.storage}
                {s.type ? ` (${s.type})` : ""}
                {s.shared ? "" : ` – alleen op ${s.node}`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Eerste om" htmlFor="sp-s">
          <Input id="sp-s" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Tussentijd (minuten)" htmlFor="sp-i">
          <Input id="sp-i" inputMode="numeric" value={String(gap)} onChange={(e) => setGap(Number(e.target.value) || 0)} />
        </Field>
        <Field label="Modus" htmlFor="sp-m">
          <Select id="sp-m" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="snapshot">Snapshot (blijft draaien)</option>
            <option value="suspend">Pauzeren</option>
            <option value="stop">Stoppen</option>
          </Select>
        </Field>
      </div>
      {steps.length > 0 && (
        <ul className="list-disc pl-5 text-sm">
          {steps.map((s) => (
            <li key={s.m.vmid}>
              {s.at}: {s.m.hostname} ({s.m.vmid} op {s.m.pve_node})
            </li>
          ))}
          {changes.map((x) => (
            <li key={x.job.id}>Aanpassen: {x.text}</li>
          ))}
          {untouched.map((t) => (
            <li key={t}>Niet aangepast: {t}</li>
          ))}
        </ul>
      )}
    </FormModal>
  );
}
