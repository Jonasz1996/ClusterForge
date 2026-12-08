"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

// Plugin veiligheidskopie (Jonas 7/12): bij Bijwerken de vinkjes Snapshot
// vooraf en Dump vooraf, standaard aan bij een update die de database kan
// migreren, en de kopieën die eerder genomen zijn met hoe je terugzet.

export type PreCopyAdvice = components["schemas"]["PreCopyAdvice"];

function size(b: number): string {
  if (b <= 0) return "grootte onbekend";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i > 1 ? 1 : 0)} ${u[i]}`;
}

export function PreCopyChoice({
  advice,
  snapshot,
  dump,
  onSnapshot,
  onDump,
}: {
  advice: PreCopyAdvice;
  snapshot: boolean;
  dump: boolean;
  onSnapshot: (v: boolean) => void;
  onDump: (v: boolean) => void;
}) {
  const dbs = advice.databases ?? [];
  const big = dbs.some((d) => d.big);
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3 text-sm dark:border-slate-700">
      <p className="font-medium">Veiligheidskopie vooraf</p>
      {advice.migration ? (
        <p className="text-amber-800 dark:text-amber-300">
          Deze update kan de database migreren: {advice.reason}. Daarom staan de
          vinkjes standaard aan.
        </p>
      ) : (
        <p className="text-slate-600 dark:text-slate-400">
          {dbs.length > 0
            ? "Geen nieuwe versie, dus geen databasemigratie verwacht; de gewone back-ups volstaan."
            : "Dit cluster heeft geen database van ClusterForge."}
        </p>
      )}
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={snapshot}
          onChange={(e) => onSnapshot(e.target.checked)}
        />
        <span>
          Snapshot vooraf
          <span className="block text-slate-500">
            Een Proxmox-snapshot van elke node die verandert, vlak voor die
            node. Snel, ook bij een grote database. Een CT met een FUSE-mount
            slaat ClusterForge over. Blijft 7 dagen staan.
          </span>
        </span>
      </label>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={dump}
          disabled={dbs.length === 0}
          onChange={(e) => onDump(e.target.checked)}
        />
        <span>
          Dump vooraf
          <span className="block text-slate-500">
            {dbs.length > 0
              ? `Eerst een dump van elke database (${dbs
                  .map((d) => `${d.name || d.engine}: ${size(d.bytes)}`)
                  .join(
                    ", ",
                  )}). Lukt die niet, dan begint de update niet. Blijft zo lang als de nachtelijke dumps.`
              : "Geen database om te dumpen."}
          </span>
          {dump && big && (
            <span className="block text-amber-800 dark:text-amber-300">
              Een database is groter dan 5 GB: de dump kan lang duren en de
              update wacht erop.
            </span>
          )}
        </span>
      </label>
      {(advice.notes ?? []).map((n, i) => (
        <p key={i} className="text-amber-800 dark:text-amber-300">
          {n}
        </p>
      ))}
      {!snapshot && !dump && advice.migration && (
        <p className="text-red-700 dark:text-red-400">
          Zonder snapshot en zonder dump is er geen terugvalpunt als de migratie
          misgaat.
        </p>
      )}
    </div>
  );
}

// PreCopyList toont de veiligheidskopieën van een cluster: welke kopie
// genomen werd, tot wanneer ze blijft, en hoe je terugzet.
export function PreCopyList({ clusterId }: { clusterId: string }) {
  const list = useQuery({
    queryKey: ["precopies", clusterId],
    queryFn: async () =>
      unwrap(
        await api.GET("/precopies", {
          params: { query: { cluster_id: clusterId } },
        }),
      ).items,
    retry: false,
  });
  const items = (list.data ?? []).slice(0, 8);
  if (items.length === 0) return null;
  return (
    <div className="rounded-md border border-slate-200 p-3 text-sm dark:border-slate-700">
      <p className="font-medium">Eerdere veiligheidskopieën van dit cluster</p>
      <ul className="mt-1 space-y-1">
        {items.map((c) => (
          <li key={c.kind + c.id}>
            <span className="font-medium">
              {c.kind === "snapshot" ? "Snapshot" : "Dump"}
            </span>{" "}
            van {c.what} ({c.name}), {new Date(c.at).toLocaleString("nl-BE")}
            {c.kind === "dump" && c.status !== "ok" ? `, ${c.status}` : ""}
            {c.kind === "dump" && c.bytes > 0 ? `, ${size(c.bytes)}` : ""}
            {c.rolled_back ? ", al eens teruggezet" : ""}
            {c.expires_at
              ? `; blijft tot ${new Date(c.expires_at).toLocaleDateString("nl-BE")}`
              : ""}
            .{" "}
            <Link href={c.href} className="underline" title={c.restore}>
              Terugzetten
            </Link>
            <span className="block text-slate-500">{c.restore}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
