"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Empty, QueryState, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { usePveHosts } from "@/lib/pvehosts";
import { call } from "@/lib/replace";

// Testronde 30/11, punt 13: spelmodus. Zet op een Proxmox-host die ook een
// werkplek is gasten tijdelijk uit, met een herinnering na een aantal uur.
// Je kiest zelf welke; een cluster dat daardoor onder zijn volle bezetting
// zakt, geeft een waarschuwing die je eerst bevestigt. Stoppen start de
// gasten weer, ook met bevestiging. Volgt internal/pvehost/gamemode.go.

type GameCluster = { id: string; name: string; environment: string; node: string; members: number; running: number };
type GameGuest = {
  vmid: number;
  type: "lxc" | "qemu";
  name: string;
  status: string;
  onboot: boolean;
  tags?: string[];
  cluster?: GameCluster;
  previous: boolean;
};
type GameMode = { id: string; node_id: string; hostname: string; pve_node: string; vmids: number[]; started_at: string; remind_at: string };
type GameView = { host: { node_id: string; hostname: string; pve_node: string }; guests: GameGuest[]; active?: GameMode };

const timeFmt = new Intl.DateTimeFormat("nl-BE", { weekday: "short", hour: "2-digit", minute: "2-digit" });

// gameWarnings volgt pvehost.GameWarnings.
function gameWarnings(guests: GameGuest[], picked: Set<number>): string[] {
  const by = new Map<string, { c: GameCluster; stop: number }>();
  for (const g of guests) {
    if (!g.cluster || g.status !== "running" || !picked.has(g.vmid)) continue;
    const im = by.get(g.cluster.id) ?? { c: g.cluster, stop: 0 };
    im.stop++;
    by.set(g.cluster.id, im);
  }
  const out: string[] = [];
  for (const { c, stop } of by.values()) {
    const after = Math.max(c.running - stop, 0);
    if (after >= c.members) continue;
    let w = `cluster ${c.name} zakt van ${c.running}/${c.members} naar ${after}/${c.members}`;
    if (after === 0) w += " en ligt dan plat";
    else if (after * 2 <= c.members) w += " en verliest zijn meerderheid (quorum)";
    if (c.environment === "prod") w += " (productie)";
    out.push(w);
  }
  return out;
}

export default function GameModePage() {
  return (
    <Suspense>
      <GameModeInner />
    </Suspense>
  );
}

function GameModeInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const hosts = usePveHosts();
  const list = (hosts.data?.hosts ?? []).filter((h) => h.online);
  const node = sp.get("node") ?? list[0]?.node_id ?? "";
  return (
    <div className="space-y-6">
      <PageHeader
        title="Spelmodus"
        description="Zet gasten op een Proxmox-host tijdelijk uit om hem vrij te maken, bijvoorbeeld om te gamen. Na de gekozen tijd krijg je een herinnering; stoppen start ze weer. Zolang de spelmodus loopt, tellen ze niet als dienst plat."
      />
      <QueryState q={hosts}>
        {list.length === 0 ? (
          <Empty>Geen Proxmox-host met een agent online.</Empty>
        ) : (
          <>
            <label className="flex items-center gap-2 text-sm">
              Host
              <select
                className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                value={node}
                onChange={(e) => router.replace(`/proxmox/spelmodus?node=${e.target.value}`)}
              >
                {list.map((h) => (
                  <option key={h.node_id} value={h.node_id}>
                    {h.hostname}
                    {h.pve_node !== h.hostname ? ` (${h.pve_node})` : ""}
                  </option>
                ))}
              </select>
            </label>
            {node && <HostGameMode key={node} node={node} />}
          </>
        )}
      </QueryState>
    </div>
  );
}

function HostGameMode({ node }: { node: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["game-mode", node],
    queryFn: () => call<GameView>("GET", `/game-mode?node=${node}`),
    refetchInterval: 15_000,
  });
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [hours, setHours] = useState(4);
  const [msg, setMsg] = useState<string | null>(null);
  const guests = useMemo(() => q.data?.guests ?? [], [q.data]);
  const active = q.data?.active;
  // De vorige keuze staat al aangevinkt, zolang je zelf niets veranderde.
  const sel = picked ?? new Set(guests.filter((g) => g.previous).map((g) => g.vmid));
  const warnings = gameWarnings(guests, sel);
  const done = (r: { job_ids: string[] }, what: string) => {
    setMsg(`${what}: ${r.job_ids.length} ${r.job_ids.length === 1 ? "taak" : "taken"} gestart; zie Taken voor het verloop.`);
    void qc.invalidateQueries({ queryKey: ["game-mode", node] });
    void qc.invalidateQueries({ queryKey: ["attention"] });
  };
  const start = useMutation({
    mutationFn: () => call<{ job_ids: string[] }>("POST", "/game-mode/start", { node_id: node, vmids: [...sel], hours, accept_degraded: warnings.length > 0 }),
    onSuccess: (r) => done(r, "Spelmodus gestart"),
    onError: (e) => setMsg(String(e)),
  });
  const end = useMutation({
    mutationFn: (startGuests: boolean) => call<{ job_ids: string[] }>("POST", "/game-mode/end", { node_id: node, start: startGuests }),
    onSuccess: (r) => done(r, "Spelmodus gestopt"),
    onError: (e) => setMsg(String(e)),
  });
  const toggle = (id: number) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const chosen = guests.filter((g) => sel.has(g.vmid));
  const onStart = async () => {
    const ok = await askConfirm(`${chosen.length} ${chosen.length === 1 ? "gast" : "gasten"} netjes afsluiten voor ${hours} uur?`, {
      title: "Spelmodus starten",
      confirmLabel: warnings.length ? "Toch uitzetten" : "Uitzetten",
      danger: warnings.length > 0,
      what: (
        <>
          {chosen.map((g) => `${g.name || g.vmid} (${g.vmid})`).join(", ")}.
          {warnings.length > 0 && <span className="mt-2 block font-medium text-red-700 dark:text-red-400">Let op: {warnings.join("; ")}.</span>}
        </>
      ),
      undo: "Ja: Spelmodus stoppen start ze weer.",
    });
    if (ok) start.mutate();
  };
  const onEnd = async (startGuests: boolean) => {
    const ok = await askConfirm(startGuests ? "Spelmodus stoppen en de gasten weer starten?" : "Spelmodus stoppen en de gasten uit laten?", {
      title: "Spelmodus stoppen",
      confirmLabel: startGuests ? "Stoppen en starten" : "Stoppen",
      what: startGuests
        ? "De gasten die nu uit staan, starten weer."
        : "De gasten blijven uit. Staan ze bij het opstarten aan (onboot), dan tellen ze na een kwartier als dienst plat.",
    });
    if (ok) end.mutate(startGuests);
  };
  return (
    <Card>
      <div className="space-y-4">
        {msg && <Alert kind="info">{msg}</Alert>}
        <QueryState q={q}>
          {active ? (
            <div className="space-y-3">
              <Alert kind="info">
                Spelmodus loopt sinds {timeFmt.format(new Date(active.started_at))}, herinnering om {timeFmt.format(new Date(active.remind_at))}.{" "}
                {active.vmids.length} {active.vmids.length === 1 ? "gast staat" : "gasten staan"} uit: {guests.filter((g) => active.vmids.includes(g.vmid)).map((g) => `${g.name || g.vmid} (${g.status === "running" ? "draait" : "uit"})`).join(", ")}.
              </Alert>
              <div className="flex flex-wrap gap-2">
                <Button disabled={end.isPending} onClick={() => void onEnd(true)}>
                  Stoppen en gasten starten
                </Button>
                <Button variant="secondary" disabled={end.isPending} onClick={() => void onEnd(false)}>
                  Stoppen, gasten uit laten
                </Button>
              </div>
            </div>
          ) : guests.length === 0 ? (
            <Empty>Geen gasten op deze host.</Empty>
          ) : (
            <>
              <p className="text-sm text-slate-500">
                Kies welke gasten uit mogen. Een node van een cluster staat erbij met de bezetting van zijn cluster; zakt een cluster onder zijn volle bezetting,
                dan vraagt ClusterForge eerst of je dat zeker wilt.
              </p>
              <div className="relative -mx-4 overflow-x-auto sm:mx-0">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={thClass}>
                        <span className="sr-only">Kiezen</span>
                      </th>
                      <th className={thClass}>Gast</th>
                      <th className={thClass}>Status</th>
                      <th className={thClass}>Cluster</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {guests.map((g) => (
                      <tr key={g.vmid}>
                        <td className={tdClass}>
                          <input type="checkbox" aria-label={`${g.name || g.vmid} kiezen`} checked={sel.has(g.vmid)} onChange={() => toggle(g.vmid)} />
                        </td>
                        <td className={tdClass}>
                          {g.type === "lxc" ? "CT" : "VM"} {g.vmid} {g.name}
                          {g.previous && (
                            <span className="ml-2">
                              <Badge tone="blue">vorige keer</Badge>
                            </span>
                          )}
                        </td>
                        <td className={tdClass}>{g.status === "running" ? "draait" : g.status === "stopped" ? "uit" : g.status}</td>
                        <td className={tdClass}>
                          {g.cluster ? (
                            <span>
                              {g.cluster.name} · {g.cluster.running}/{g.cluster.members}
                              {g.cluster.environment === "prod" && (
                                <span className="ml-2">
                                  <Badge tone="red">prod</Badge>
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {warnings.length > 0 && <Alert kind="error">Let op: {warnings.join("; ")}.</Alert>}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm">
                  Herinnering na
                  <input
                    type="number"
                    min={1}
                    max={72}
                    value={hours}
                    onChange={(e) => setHours(Math.max(1, Math.min(72, Number(e.target.value) || 1)))}
                    className="w-20 rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                  />
                  uur
                </label>
                <Button disabled={chosen.length === 0 || start.isPending} onClick={() => void onStart()}>
                  Spelmodus starten{chosen.length ? ` (${chosen.length})` : ""}
                </Button>
              </div>
            </>
          )}
        </QueryState>
      </div>
    </Card>
  );
}
