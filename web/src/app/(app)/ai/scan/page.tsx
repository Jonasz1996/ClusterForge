"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionCard } from "@/components/ai/ActionCard";
import { AiStatusLine, JobProgress } from "@/components/ai/parts";
import { Markdown } from "@/components/Markdown";
import { Empty, QueryState } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, cx, PageHeader } from "@/components/ui";
import { jobLive, severityTone, useAiScans, useStartAiScan, type AiAction, type AiFinding, type AiScan } from "@/lib/ai";
import { auditTimeFmt } from "@/lib/audit";
import { useIsAdmin } from "@/lib/inventory";

const order = { kritiek: 0, hoog: 1, middel: 2, laag: 3 } as const;

// De AI-scan (plugin ai, Jonas 7/12): het lokale model leest de hele
// toestand van ClusterForge (clusters, agents, alarmen, logs, versies),
// weegt de impact en stelt fixes voor. Een fix gebeurt pas als een
// beheerder ze bevestigt.
export default function AiScanPage() {
  const admin = useIsAdmin();
  const scans = useAiScans(admin);
  const start = useStartAiScan();
  const [pick, setPick] = useState("");
  const live = jobLive(scans.data?.job);
  const items = scans.data?.items ?? [];
  const scan = items.find((s) => s.id === pick) ?? items[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI-scan"
        description="Het lokale model leest alles van ClusterForge (clusters, agents, alarmen, logs, versies), zegt wat de impact is en stelt fixes voor. Een fix voert ClusterForge pas uit als jij ze bevestigt."
        actions={
          admin && (
            <Button onClick={() => start.mutate()} disabled={start.isPending || live}>
              {live ? "Scan loopt…" : "Scan starten"}
            </Button>
          )
        }
      />
      <AiStatusLine />
      {!admin ? (
        <Alert kind="info">De AI-scan is voor beheerders.</Alert>
      ) : (
        <QueryState q={scans}>
          {start.isError && <Alert>{start.error.message}</Alert>}
          {scans.data?.job && (live || scans.data.job.status !== "done") && <JobProgress job={scans.data.job} canCancel />}
          {items.length === 0 ? (
            !live && <Empty>Nog geen scan. Een scan wacht op het GPU-venster en duurt enkele minuten.</Empty>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
              <aside className="space-y-1">
                <h2 className="mb-2 text-sm font-semibold">Scans</h2>
                {items.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setPick(s.id)}
                    className={cx(
                      "block w-full rounded-md px-3 py-2 text-left text-sm",
                      s.id === scan?.id ? "bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800",
                    )}
                  >
                    <span className="font-medium">{auditTimeFmt.format(new Date(s.created_at))}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {s.findings.length} {s.findings.length === 1 ? "bevinding" : "bevindingen"}
                      {s.actions.some((a) => a.status === "pending") ? ` · ${s.actions.filter((a) => a.status === "pending").length} voorstel(len) open` : ""}
                    </span>
                  </button>
                ))}
              </aside>
              {scan && <ScanView scan={scan} />}
            </div>
          )}
        </QueryState>
      )}
    </div>
  );
}

function ScanView({ scan }: { scan: AiScan }) {
  const byId = new Map(scan.actions.map((a) => [a.id, a]));
  const used = new Set(scan.findings.flatMap((f) => f.actions));
  const loose = scan.actions.filter((a) => !used.has(a.id));
  const findings = [...scan.findings].sort((a, b) => order[a.severity] - order[b.severity]);
  return (
    <div className="min-w-0 space-y-4">
      <Card title="Samenvatting">
        <Markdown text={scan.summary || "Geen samenvatting."} />
        <p className="mt-3 text-xs text-slate-500">
          {scan.model} · {Math.round(scan.input_chars / 1000)}k tekens van de toestand gelezen
          {scan.dropped.length > 0 ? ` · niet gelezen (te groot voor de context): ${scan.dropped.join(", ")}` : ""}
        </p>
      </Card>
      {findings.length === 0 && <Empty>De AI vond niets dat aandacht vraagt.</Empty>}
      {findings.map((f, i) => (
        <FindingCard key={i} f={f} actions={f.actions.map((id) => byId.get(id)).filter((a): a is AiAction => !!a)} />
      ))}
      {loose.length > 0 && (
        <Card title="Andere voorstellen">
          <div className="space-y-2">
            {loose.map((a) => (
              <ActionCard key={a.id} a={a} compact />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function FindingCard({ f, actions }: { f: AiFinding; actions: AiAction[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={severityTone[f.severity]}>{f.severity}</Badge>
        <h3 className="font-semibold">{f.title}</h3>
        {f.link && (
          <Link href={f.link} className="text-xs text-brand-700 underline dark:text-sky-300">
            bekijken
          </Link>
        )}
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[6rem_minmax(0,1fr)]">
        {f.impact && (
          <>
            <dt className="text-slate-500">Impact</dt>
            <dd>{f.impact}</dd>
          </>
        )}
        {f.cause && (
          <>
            <dt className="text-slate-500">Oorzaak</dt>
            <dd>{f.cause}</dd>
          </>
        )}
        {f.fix && (
          <>
            <dt className="text-slate-500">Fix</dt>
            <dd>
              <Markdown text={f.fix} />
            </dd>
          </>
        )}
      </dl>
      {f.notes.map((n) => (
        <p key={n} className="mt-1 text-xs text-slate-500">
          {n}
        </p>
      ))}
      {actions.length > 0 && (
        <div className="mt-3 space-y-2">
          {actions.map((a) => (
            <ActionCard key={a.id} a={a} compact />
          ))}
        </div>
      )}
    </section>
  );
}
