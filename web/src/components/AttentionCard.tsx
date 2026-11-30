"use client";

import Link from "next/link";
import { useState } from "react";
import { RestartService } from "@/components/RestartService";
import { RunCommandAction } from "@/components/RunCommandAction";
import { Modal } from "@/components/Modal";
import { Alert, Badge, Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { useAttention, useAttentionSnoozes, useSnoozeAttention, useUnsnoozeAttention, type AttentionItem } from "@/lib/attention";
import { askConfirm } from "@/components/Confirm";
import { useMe } from "@/lib/auth";
import { since } from "@/lib/zabbixMonitoring";

type Action = NonNullable<AttentionItem["actions"]>[number];

// AttentionCard is "Wat moet ik doen" (fase 47): één lijst met wat nu een
// actie vraagt, per oorzaak. Dezelfde oorzaak op 25 nodes is één regel. Elke
// regel zegt of gebruikers er iets van merken (dienst werkt of plat), heeft
// de acties bij zich (logs, herstarten, de juiste pagina) en een uitleg in
// gewone taal. Alles in orde: één groene regel.
export function AttentionCard() {
  const q = useAttention();
  const isAdmin = useMe().data?.user.role === "admin";
  const items = q.data?.items ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [restart, setRestart] = useState<{ unit: string; nodeIds: string[] } | null>(null);
  const [command, setCommand] = useState<{ title: string; script: string; nodeIds: string[] } | null>(null);
  const [snooze, setSnooze] = useState<AttentionItem | null>(null);
  const snoozes = useAttentionSnoozes(q.isSuccess);
  const unsnooze = useUnsnoozeAttention();
  const away = snoozes.data?.items ?? [];
  const now = items.filter((i) => i.tone === "red");
  const later = items.filter((i) => i.tone !== "red");

  const action = (a: Action, it: AttentionItem) => {
    const cls =
      "rounded-md border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-700 hover:border-brand-500 hover:text-brand-700 dark:border-slate-600 dark:text-slate-200 dark:hover:text-sky-300";
    if (a.kind === "restart_service") {
      if (!isAdmin || !a.unit || !a.node_ids?.length) return null;
      return (
        <button key={a.label} type="button" className={cls} onClick={() => setRestart({ unit: a.unit!, nodeIds: a.node_ids! })}>
          {a.label}
        </button>
      );
    }
    if (a.kind === "run_command") {
      if (!isAdmin || !a.script || !a.node_ids?.length) return null;
      return (
        <button
          key={a.label}
          type="button"
          className={cls}
          onClick={() => setCommand({ title: a.title ?? a.label, script: a.script!, nodeIds: a.node_ids! })}
        >
          {a.label}
        </button>
      );
    }
    if (!a.href) return null;
    // Logs zijn alleen voor beheerders.
    if (!isAdmin && a.href.startsWith("/logs")) return null;
    return (
      <Link key={a.label + it.id} href={a.href} className={cls}>
        {a.label}
      </Link>
    );
  };

  const row = (it: AttentionItem) => (
    <li key={it.id} className="rounded-md px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60">
      <div className="flex items-start gap-3">
        <span
          aria-label={it.tone === "red" ? "ernstig" : "waarschuwing"}
          className={cx("mt-1.5 size-2.5 shrink-0 rounded-full", it.tone === "red" ? "bg-red-500" : "bg-amber-400")}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={it.href} className="text-sm font-medium hover:underline">
              {it.title}
            </Link>
            {it.impact === "service_ok" && <Badge tone="green">dienst werkt</Badge>}
            {it.impact === "service_down" && <Badge tone="red">dienst plat</Badge>}
            {it.since && (
              <span className="text-xs text-slate-400" title={`Sinds ${new Date(it.since).toLocaleString("nl-BE")}`}>
                sinds {since(it.since)}
              </span>
            )}
          </div>
          {it.detail && <p className="truncate text-xs text-slate-500">{it.detail}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {(it.actions ?? []).map((a) => action(a, it))}
            <Link
              href={it.href}
              className="rounded-md px-1.5 py-0.5 text-xs text-brand-700 hover:bg-brand-50 dark:text-sky-300 dark:hover:bg-slate-700"
            >
              Openen ›
            </Link>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setSnooze(it)}
                className="rounded-md px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
              >
                Wegzetten…
              </button>
            )}
            {it.help && (
              <button
                type="button"
                onClick={() => setOpen(open === it.id ? null : it.id)}
                aria-expanded={open === it.id}
                className="rounded-md px-1.5 py-0.5 text-xs text-brand-700 hover:bg-brand-50 dark:text-sky-300 dark:hover:bg-slate-700"
              >
                Uitleg
              </button>
            )}
          </div>
          {it.help && open === it.id && (
            <p className="mt-2 rounded-md bg-brand-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">{it.help}</p>
          )}
        </div>
      </div>
    </li>
  );

  return (
    <Card title="Wat moet ik doen">
      {q.isLoading && <p className="text-sm text-slate-500">Laden…</p>}
      {q.isError && <Alert>Kon niet nagaan wat aandacht vraagt. Ververs de pagina; lukt het dan nog niet, kijk of de server draait.</Alert>}
      {q.data && items.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
          Niets dat nu een actie vraagt.
        </p>
      )}
      {now.length > 0 && (
        <section>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-red-700 uppercase dark:text-red-300">Nu doen</h3>
          <ul className="-mx-2 space-y-0.5">{now.map(row)}</ul>
        </section>
      )}
      {later.length > 0 && (
        <section className={now.length > 0 ? "mt-4" : ""}>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">Mag even wachten</h3>
          <ul className="-mx-2 space-y-0.5">{later.map(row)}</ul>
        </section>
      )}
      {away.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs text-slate-500">Weggezet ({away.length})</summary>
          <ul className="mt-1 space-y-1">
            {away.map((z) => (
              <li key={z.item_id} className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium">{z.title}</span>
                <span className="text-slate-500">
                  tot {new Date(z.until).toLocaleString("nl-BE", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}
                  , door {z.created_by || "?"}: {z.reason}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    className="text-brand-700 underline dark:text-sky-300"
                    disabled={unsnooze.isPending}
                    onClick={async () => {
                      if (await askConfirm(`'${z.title}' terugzetten in Wat moet ik doen?`, { title: "Terugzetten", confirmLabel: "Terugzetten" }))
                        unsnooze.mutate(z.item_id);
                    }}
                  >
                    terugzetten
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {snooze && <SnoozeModal item={snooze} onClose={() => setSnooze(null)} />}
      {restart && <RestartService unit={restart.unit} nodeIds={restart.nodeIds} onClose={() => setRestart(null)} />}
      {command && <RunCommandAction title={command.title} script={command.script} nodeIds={command.nodeIds} onClose={() => setCommand(null)} />}
    </Card>
  );
}

// SnoozeModal zet een regel tijdelijk weg (backlog 17), met een reden. Ze
// komt vanzelf terug na de gekozen tijd, of eerder als er meer bij komt.
function SnoozeModal({ item, onClose }: { item: AttentionItem; onClose: () => void }) {
  const m = useSnoozeAttention();
  const [days, setDays] = useState<1 | 7>(1);
  const [reason, setReason] = useState("");
  return (
    <Modal title="Regel wegzetten" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return;
          m.mutate({ id: item.id, days, reason: reason.trim() }, { onSuccess: onClose });
        }}
      >
        <p className="text-sm">
          <span className="font-medium">{item.title}</span> verdwijnt uit Wat moet ik doen en uit de tellers in het menu. Ze komt vanzelf terug na de
          gekozen tijd, of meteen als er meer bij komt dan nu ({item.count}). Wie wegzet en waarom, staat in het logboek.
        </p>
        <Field label="Hoe lang" htmlFor="snooze-days">
          <Select id="snooze-days" value={days} onChange={(e) => setDays(Number(e.target.value) as 1 | 7)}>
            <option value={1}>1 dag</option>
            <option value={7}>1 week</option>
          </Select>
        </Field>
        <Field label="Reden" htmlFor="snooze-reason" hint="Bv. nieuwe SSD besteld, levering vrijdag">
          <Input id="snooze-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        {m.isError && <Alert>{(m.error as Error).message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button type="submit" disabled={m.isPending || !reason.trim()}>
            Wegzetten
          </Button>
        </div>
      </form>
    </Modal>
  );
}
