"use client";

import Link from "next/link";
import { Badge, Button } from "@/components/ui";
import { bytes, clock, jobLive, jobStatusLabel, useAiStatus, useCancelAiJob, type AiJob, type AiStatus } from "@/lib/ai";

// AiStatusBar toont of de AI nu kan antwoorden en waarom niet: het venster
// op de GPU, Ollama, het model, wat er in de GPU staat en de wachtrij. Een
// vraag buiten het venster wacht gewoon; ClusterForge laadt nooit een ander
// model en verandert niets aan Ollama.
export function AiStatusBar({ s }: { s: AiStatus }) {
  const g = s.gate;
  const st = s.settings;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        {g.ok ? <Badge tone="green">klaar voor een vraag</Badge> : <Badge tone="amber">vragen wachten</Badge>}
        <span className="text-slate-700 dark:text-slate-300">
          {st.model} op {st.ollama_url}
          {g.version ? ` (Ollama ${g.version})` : ""}
        </span>
        {s.queued + s.running > 0 && (
          <span className="text-xs text-slate-500">
            {s.running > 0 ? `${s.running} bezig` : ""}
            {s.running > 0 && s.queued > 0 ? ", " : ""}
            {s.queued > 0 ? `${s.queued} in de wachtrij` : ""}
          </span>
        )}
        {s.can_act && s.pending_actions > 0 && (
          <Link href="/ai/acties" className="text-xs font-medium text-brand-700 underline dark:text-sky-300">
            {s.pending_actions} {s.pending_actions === 1 ? "voorstel wacht" : "voorstellen wachten"} op bevestiging
          </Link>
        )}
      </div>
      {!g.ok && g.why && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Waarom: {g.why}.</p>}
      <p className="mt-1 text-xs text-slate-500">
        GPU-venster {st.windows_label}
        {g.window_open
          ? g.closes_at
            ? `, nu open tot ${clock(g.closes_at)}`
            : ", nu open"
          : g.next_open_at
            ? `, opent om ${clock(g.next_open_at)}`
            : ""}
        {g.loaded.length > 0
          ? ` · in de GPU: ${g.loaded
              .map((l) => `${l.name} (${bytes(l.size_vram)}, context ${l.context_length}${l.expires_at ? `, tot ${clock(l.expires_at)}` : ""})`)
              .join(", ")}`
          : g.reachable
            ? " · de GPU is leeg"
            : ""}
      </p>
    </div>
  );
}

// useAiStatusBar laadt de stand voor de kop van elke AI-pagina.
export function AiStatusLine() {
  const s = useAiStatus();
  if (!s.data) return null;
  return <AiStatusBar s={s.data} />;
}

// JobProgress toont een vraag of scan die wacht of loopt, met annuleren.
export function JobProgress({ job, canCancel }: { job: AiJob; canCancel: boolean }) {
  const cancel = useCancelAiJob();
  const live = jobLive(job);
  const p = job.progress;
  let text = jobStatusLabel[job.status] ?? job.status;
  if (job.status === "queued") {
    text = job.position > 1 ? `In de wachtrij, plaats ${job.position}` : "In de wachtrij";
    if (job.waiting) text += `: ${job.waiting}`;
  } else if (job.status === "running") {
    const phase = p.phase === "lezen" ? "leest ClusterForge" : p.phase === "voorstellen" ? "schrijft voorstellen" : "denkt na";
    text = `Bezig (ronde ${Math.max(1, p.round)}): ${phase}`;
    if (p.reading.length > 0) text += ` (${p.reading.join(", ")})`;
  } else if (job.error) {
    text += `: ${job.error}`;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
      {live && <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-brand-500" aria-hidden />}
      <span className="min-w-0 flex-1 text-slate-700 dark:text-slate-300">{text}</span>
      {live && (
        <span className="text-xs text-slate-500">
          {job.status === "queued" ? `wacht hoogstens tot ${clock(job.deadline)}` : `sinds ${clock(job.started_at)}`}
        </span>
      )}
      {live && canCancel && (
        <Button variant="ghost" className="px-2 py-1 text-xs" disabled={cancel.isPending} onClick={() => cancel.mutate(job.id)}>
          Annuleren
        </Button>
      )}
    </div>
  );
}
