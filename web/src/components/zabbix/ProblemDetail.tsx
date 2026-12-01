"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Modal } from "@/components/Modal";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Textarea } from "@/components/ui";
import { useIsAdmin } from "@/lib/inventory";
import { call } from "@/lib/replace";
import { severityLabel, type ZabbixProblem } from "@/lib/zabbixMonitoring";

// Probleemdetail (backlog 5): wat er met een Zabbix-probleem al gebeurde
// (bevestigd, berichten, ernst, gesloten, door wie en wanneer) en wat
// ClusterForge vlak ervoor op dezelfde nodes veranderde.

type HistoryItem = { at: string; user: string; actions: string[]; message?: string };
type Change = {
  id: number;
  ts: string;
  action: string;
  summary: string;
  actor: { type: string; name?: string | null };
  node?: { id: string; name: string } | null;
};
type Detail = {
  problem: ZabbixProblem;
  open: boolean;
  resolved_at: string | null;
  history: HistoryItem[];
  changes: Change[];
  changes_from: string;
  changes_to: string;
};

const fmt = new Intl.DateTimeFormat("nl-BE", { dateStyle: "short", timeStyle: "short" });
const btn =
  "shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

function minutes(a: string, b: string) {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} u ${m % 60} min` : `${h} u`;
}

export function ProblemDetailButton({ p }: { p: Pick<ZabbixProblem, "eventid" | "name"> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={btn} onClick={() => setOpen(true)}>
        Details
      </button>
      {open && <ProblemDetail eventid={p.eventid} name={p.name} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ProblemDetail({ eventid, name, onClose }: { eventid: string; name: string; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["zabbix-problem", eventid],
    queryFn: () => call<Detail>("GET", `/zabbix-problem?eventid=${eventid}`),
  });
  const d = q.data;
  return (
    <Modal title={name} onClose={onClose}>
      {q.isLoading && <p className="text-sm text-slate-500">Laden…</p>}
      {q.error && <Alert>{q.error instanceof Error ? q.error.message : "Het probleem kon niet geladen worden."}</Alert>}
      {d && (
        <div className="space-y-5 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <Badge tone={d.problem.severity >= 4 ? "red" : d.problem.severity >= 2 ? "amber" : "slate"}>{severityLabel[d.problem.severity]}</Badge>
            <span>begonnen {fmt.format(new Date(d.problem.since))}</span>
            {d.resolved_at ? (
              <Badge tone="green">
                opgelost {fmt.format(new Date(d.resolved_at))}, na {minutes(d.problem.since, d.resolved_at)}
              </Badge>
            ) : (
              <Badge tone="amber">open</Badge>
            )}
          </p>

          <section>
            <h3 className="font-semibold">Wat er al gebeurde</h3>
            {d.history.length === 0 ? (
              <p className="mt-1 text-slate-500">Niemand heeft dit probleem al bevestigd of er een bericht bij gezet.</p>
            ) : (
              <ol className="mt-2 space-y-2 border-l border-slate-200 pl-3 dark:border-slate-700">
                {d.history.map((h, i) => (
                  <li key={i}>
                    <span className="text-xs text-slate-500">{fmt.format(new Date(h.at))}</span> <span className="font-medium">{h.user}</span>
                    {h.actions.length > 0 && <span>: {h.actions.join(", ")}</span>}
                    {h.message && <p className="mt-0.5 rounded bg-slate-50 px-2 py-1 dark:bg-slate-800">{h.message}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {d.open && <Escalate eventid={eventid} name={name} />}

          <section>
            <h3 className="font-semibold">Wat ClusterForge vlak ervoor veranderde</h3>
            <p className="text-xs text-slate-500">
              Op de nodes van dit probleem, van {fmt.format(new Date(d.changes_from))} tot {fmt.format(new Date(d.changes_to))}.
            </p>
            {d.problem.hosts.every((h) => !h.node) ? (
              <p className="mt-1 text-slate-500">Deze host is niet aan een node van ClusterForge gekoppeld.</p>
            ) : d.changes.length === 0 ? (
              <p className="mt-1 text-slate-500">In die tijd veranderde ClusterForge niets op deze nodes.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {d.changes.map((c) => (
                  <li key={c.id}>
                    <span className="text-xs text-slate-500">{fmt.format(new Date(c.ts))}</span> {c.summary}
                    {c.actor.name && <span className="text-xs text-slate-500"> · {c.actor.name}</span>}
                  </li>
                ))}
              </ul>
            )}
            {d.problem.hosts.some((h) => h.node) && (
              <Link href={`/logboek?node=${d.problem.hosts.find((h) => h.node)!.node!.node_id}`} className="mt-2 inline-block text-xs text-brand-700 underline dark:text-sky-300">
                Volledig logboek van de node
              </Link>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

// Escalate geeft een open probleem door (backlog 8): een bericht bij het
// probleem in Zabbix en een melding op alle kanalen, na bevestiging.
function Escalate({ eventid, name }: { eventid: string; name: string }) {
  const admin = useIsAdmin();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const esc = useMutation({
    mutationFn: () => call<void>("POST", "/zabbix-problem/escalate", { eventid, note }),
    onSuccess: () => {
      toast("Geëscaleerd: de melding gaat naar alle kanalen.");
      setNote("");
      void qc.invalidateQueries({ queryKey: ["zabbix-problem", eventid] });
    },
  });
  if (!admin) return null;
  const go = async () => {
    const ok = await askConfirm(`"${name}" escaleren?`, {
      confirmLabel: "Escaleren",
      what: "ClusterForge zet een bericht bij het probleem in Zabbix en stuurt een kritieke melding naar alle kanalen, ook in de stille uren. Het probleem zelf blijft open en onbevestigd.",
    });
    if (ok) esc.mutate();
  };
  return (
    <section className="rounded-md border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/30">
      <h3 className="font-semibold">Escaleren</h3>
      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Vraag hulp: iedereen die de meldingen krijgt, ziet het meteen.</p>
      <Textarea
        className="mt-2"
        rows={2}
        maxLength={500}
        placeholder="Toelichting (optioneel), zoals wat je al probeerde"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label="Toelichting"
      />
      {esc.error && <Alert>{esc.error instanceof Error ? esc.error.message : "Escaleren mislukte"}</Alert>}
      <div className="mt-2 flex justify-end">
        <Button variant="secondary" disabled={esc.isPending} onClick={() => void go()}>
          Escaleren…
        </Button>
      </div>
    </section>
  );
}
