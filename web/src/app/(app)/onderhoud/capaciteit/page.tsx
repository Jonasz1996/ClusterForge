"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Empty, QueryState, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { useMe } from "@/lib/auth";
import { call } from "@/lib/replace";

// Capaciteitsplanning (backlog 4): per schijf de groei en wanneer hij vol
// zit, met een drempel in weken voor het overzicht.

type Point = { day: string; used_bytes: number; size_bytes: number };
type Item = {
  kind: "node" | "storage";
  key: string;
  label: string;
  location: string;
  href: string;
  used_bytes: number;
  size_bytes: number;
  percent: number;
  per_week_bytes: number | null;
  days_left: number | null;
  soon: boolean;
  points: Point[];
};
type Capacity = { weeks: number; window_days: number; items: Item[] };

const linkClass = "text-brand-600 hover:underline dark:text-sky-300";

function size(b: number) {
  const a = Math.abs(b);
  if (a >= 1 << 40) return `${(b / (1 << 40)).toFixed(1)} TiB`;
  if (a >= 1 << 30) return `${(b / (1 << 30)).toFixed(1)} GiB`;
  return `${Math.round(b / (1 << 20))} MiB`;
}

function daysText(d: number) {
  if (d < 1) return "binnen een dag";
  if (d < 14) return Math.round(d) === 1 ? "over 1 dag" : `over ${Math.round(d)} dagen`;
  if (d > 365 * 2) return "over meer dan twee jaar";
  return `over ${Math.round(d / 7)} weken`;
}

// Spark tekent de bezetting in procent over de metingen.
function Spark({ points }: { points: Point[] }) {
  if (points.length < 2) return null;
  const w = 96;
  const h = 24;
  const ys = points.map((p) => (p.size_bytes > 0 ? p.used_bytes / p.size_bytes : 0));
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const span = max - min || 1;
  const d = ys.map((y, i) => `${i === 0 ? "M" : "L"}${((i / (ys.length - 1)) * w).toFixed(1)},${(h - 2 - ((y - min) / span) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="text-brand-600 dark:text-sky-300">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} />
    </svg>
  );
}

export default function CapacityPage() {
  const admin = useMe().data?.user.role === "admin";
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["capacity"], queryFn: () => call<Capacity>("GET", "/capacity") });
  const [weeks, setWeeks] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (w: number) => call<Capacity>("PUT", "/capacity/settings", { weeks: w }),
    onSuccess: (d) => {
      qc.setQueryData(["capacity"], d);
      setWeeks(null);
      void qc.invalidateQueries({ queryKey: ["attention"] });
    },
  });
  const data = q.data;
  const shown = weeks ?? String(data?.weeks ?? "");
  const soon = data?.items.filter((i) => i.soon) ?? [];

  const submit = async () => {
    const w = Number(shown);
    if (await askConfirm(`Waarschuwen als een schijf binnen ${w} ${w === 1 ? "week" : "weken"} vol zit?`, { confirmLabel: "Bewaren" })) save.mutate(w);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Capaciteit"
        description="Per schijf hoe snel hij groeit en wanneer hij vol zit, volgens de trend van de laatste weken. ClusterForge meet elk uur de bestandssystemen van de nodes en de Proxmox-opslag; na vijf dagen metingen komt er een voorspelling."
      />
      <QueryState q={q}>
        {data && (
          <>
            <Card title="Drempel">
              <div className="flex flex-wrap items-end gap-3 text-sm">
                <label className="block">
                  <span className="text-xs text-slate-500">Waarschuwen als een schijf vol zit binnen (weken)</span>
                  <Input
                    type="number"
                    min={1}
                    max={52}
                    className="w-28"
                    value={shown}
                    disabled={!admin}
                    onChange={(e) => setWeeks(e.target.value)}
                  />
                </label>
                {admin && (
                  <Button
                    variant="secondary"
                    disabled={save.isPending || weeks === null || Number(shown) === data.weeks || !(Number(shown) >= 1 && Number(shown) <= 52)}
                    onClick={() => void submit()}
                  >
                    Bewaren…
                  </Button>
                )}
                <span className="text-xs text-slate-500">
                  Binnen een week is rood op het overzicht, binnen de drempel oranje. De trend gebruikt de laatste {data.window_days} dagen.
                </span>
              </div>
              {save.error && <Alert>{save.error instanceof Error ? save.error.message : "Bewaren mislukte"}</Alert>}
            </Card>
            {soon.length > 0 && (
              <Alert>
                {soon.length === 1 ? "Eén schijf zit" : `${soon.length} schijven zitten`} binnen {data.weeks} {data.weeks === 1 ? "week" : "weken"} vol. Maak ruimte vrij bij{" "}
                <Link href="/onderhoud/resources" className="underline">
                  Resources
                </Link>{" "}
                of vergroot de schijf.
              </Alert>
            )}
            {data.items.length === 0 ? (
              <Empty>Nog geen metingen. De eerste komt een minuut na het starten van de server, daarna elk uur.</Empty>
            ) : (
              <Card title="Schijven">
                <div className="overflow-x-auto">
                  <table className={tableClass}>
                    <thead className="border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className={thClass}>Schijf</th>
                        <th className={thClass}>Waar</th>
                        <th className={thClass}>Bezet</th>
                        <th className={thClass}>Groei per week</th>
                        <th className={thClass}>Vol</th>
                        <th className={thClass}>Trend</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.items.map((it) => (
                        <tr key={`${it.kind}:${it.key}`}>
                          <td className={tdClass}>
                            <Link href={it.href} className={linkClass}>
                              {it.label}
                            </Link>
                            <span className="block text-xs text-slate-500">{it.kind === "node" ? "bestandssysteem" : "Proxmox-opslag"}</span>
                          </td>
                          <td className={tdClass}>{it.location}</td>
                          <td className={tdClass}>
                            <Badge tone={it.percent >= 90 ? "red" : it.percent >= 80 ? "amber" : "slate"}>{Math.round(it.percent)} %</Badge>
                            <span className="block text-xs text-slate-500">
                              {size(it.used_bytes)} van {size(it.size_bytes)}
                            </span>
                          </td>
                          <td className={tdClass}>{it.per_week_bytes === null ? <span className="text-slate-400">nog te weinig metingen</span> : size(it.per_week_bytes)}</td>
                          <td className={tdClass}>
                            {it.days_left === null ? (
                              <span className="text-slate-400">{it.per_week_bytes === null ? "–" : "groeit niet"}</span>
                            ) : (
                              <Badge tone={it.days_left <= 7 ? "red" : it.soon ? "amber" : "slate"}>{daysText(it.days_left)}</Badge>
                            )}
                          </td>
                          <td className={tdClass}>
                            <Spark points={it.points} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
