"use client";

import { askConfirm } from "@/components/Confirm";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HistoryCard } from "@/components/audit/AuditList";
import { jobDuration, JobStatusBadge } from "@/components/jobs/JobList";
import { FailedDeploy } from "@/components/jobs/FailedDeploy";
import { ResumeUpdate } from "@/components/jobs/ResumeUpdate";
import { ApplyUnhealthy, applyUnhealthy } from "@/components/jobs/ApplyUnhealthy";
import { Steps } from "@/components/jobs/Steps";
import { QueryState } from "@/components/inventory/bits";
import { Alert, Button, Card, PageHeader } from "@/components/ui";
import { useIsAdmin, useNode } from "@/lib/inventory";
import { useRetryJob } from "@/lib/deploy";
import { jobActive, useCancelJob, useJob, useSkipJobGates } from "@/lib/proxmox";

export default function JobDetailPage() {
  return (
    <Suspense>
      <JobDetailInner />
    </Suspense>
  );
}

const fmt = new Intl.DateTimeFormat("nl-BE", { dateStyle: "medium", timeStyle: "medium" });
const dlClass = "grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 text-sm";
const dtClass = "text-slate-500";

function JobDetailInner() {
  const id = useSearchParams().get("id") ?? "";
  const job = useJob(id);
  const isAdmin = useIsAdmin();
  const cancel = useCancelJob();
  const retry = useRetryJob();
  const skipGates = useSkipJobGates();
  if (id === "") return <Alert>Geen taak opgegeven.</Alert>;

  return (
    <QueryState q={job}>
      {job.data && (
        <div className="space-y-6">
          <div className="text-sm">
            <Link href="/taken" className="text-slate-500 hover:underline">
              ← Taken
            </Link>
          </div>
          <PageHeader
            title={job.data.title}
            description={
              <span className="inline-flex items-center gap-2">
                <JobStatusBadge status={job.data.status} />
                {job.data.cancel_requested && jobActive(job.data.status) && <span>wordt geannuleerd…</span>}
              </span>
            }
            actions={
              isAdmin &&
              (jobActive(job.data.status)
                ? !job.data.cancel_requested && (
                    <Button
                      variant="secondary"
                      disabled={cancel.isPending}
                      onClick={async () => {
                        // Testlijst 3, N24: de knoppen zeggen wat ze doen; "Annuleren" in
                        // het venster liet de taak vroeger gewoon doorlopen.
                        if (
                          await askConfirm("Deze taak stoppen? Een lopende Proxmox-taak wordt ook gestopt.", {
                            title: "Taak stoppen",
                            confirmLabel: "Taak echt stoppen",
                            cancelLabel: "Laten lopen",
                            danger: true,
                            undo: "Nee, maar Opnieuw proberen gaat daarna verder bij de stap die misliep.",
                          })
                        )
                          cancel.mutate(job.data!.id);
                      }}
                    >
                      Taak stoppen
                    </Button>
                  )
                : job.data.retryable && (
                    <Button disabled={retry.isPending} onClick={() => retry.mutate(job.data!.id)}>
                      Opnieuw proberen
                    </Button>
                  ))
            }
          />
          {job.data.status === "failed" && job.data.error && <Alert>{job.data.error}</Alert>}
          {isAdmin && job.data.can_skip_gates && (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Wacht deze taak op de load-gate, of stopte ze daarop? Met Toch doorgaan slaat de gate de rest van deze
                  taak over{jobActive(job.data.status) ? "" : " en gaat de taak verder bij de stap die misliep"}. Dit komt
                  in het logboek.
                </p>
                <Button
                  variant="secondary"
                  disabled={skipGates.isPending}
                  onClick={async () => {
                    if (
                      await askConfirm(
                        "De load-gate wacht tot een node rustig is, zodat een update niet bovenop hoge belasting komt. Toch doorgaan laat elke node van deze taak meteen door.",
                        {
                          title: "Toch doorgaan",
                          confirmLabel: "Toch doorgaan",
                          cancelLabel: "Laten wachten",
                          undo: "Nee; in het logboek blijft staan wie dit koos.",
                        },
                      )
                    )
                      skipGates.mutate(job.data!.id);
                  }}
                >
                  Toch doorgaan
                </Button>
              </div>
            </Card>
          )}
          {job.data.gates_skipped_at && (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Toch doorgaan gekozen op {fmt.format(new Date(job.data.gates_skipped_at))}: de load-gate laat deze taak door.
            </p>
          )}
          {skipGates.error && <Alert>{skipGates.error.message}</Alert>}
          {applyUnhealthy(job.data) && <ApplyUnhealthy job={job.data} />}
          {job.data.retryable && (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Opnieuw proberen gaat verder bij de stap die misliep; wat al gelukt is, wordt overgeslagen.
            </p>
          )}
          {retry.error && <Alert>{retry.error.message}</Alert>}
          {isAdmin && job.data.kind === "cluster.deploy" && (job.data.status === "failed" || job.data.status === "canceled") && (
            <FailedDeploy job={job.data} />
          )}
          {isAdmin && job.data.kind === "updates.run" && job.data.cluster_id && (job.data.status === "failed" || job.data.status === "canceled") && (
            <ResumeUpdate job={job.data} />
          )}
          <Card>
            <dl className={dlClass}>
              <dt className={dtClass}>Gevraagd door</dt>
              <dd>{job.data.requested_by ?? "systeem"}</dd>
              <dt className={dtClass}>Aangemaakt</dt>
              <dd>{fmt.format(new Date(job.data.created_at))}</dd>
              <dt className={dtClass}>Gestart</dt>
              <dd>{job.data.started_at ? fmt.format(new Date(job.data.started_at)) : "nog niet"}</dd>
              <dt className={dtClass}>Klaar</dt>
              <dd>{job.data.finished_at ? fmt.format(new Date(job.data.finished_at)) : "nog niet"}</dd>
              <dt className={dtClass}>Duur</dt>
              <dd className="tabular-nums">{jobDuration(job.data)}</dd>
              {job.data.node_id && <NodeLink id={job.data.node_id} />}
              {job.data.attempts > 1 && (
                <>
                  <dt className={dtClass}>Pogingen</dt>
                  <dd>{job.data.attempts} (hervat na een herstart van de server; dat telt niet als onderbreking)</dd>
                </>
              )}
            </dl>
          </Card>
          <Steps job={job.data} />
          <HistoryCard filter={{ job: job.data.id }} isAdmin={isAdmin} />
        </div>
      )}
    </QueryState>
  );
}

function NodeLink({ id }: { id: string }) {
  const node = useNode(id);
  return (
    <>
      <dt className={dtClass}>Node</dt>
      <dd>
        <Link href={`/nodes/detail?id=${id}`} className="text-brand-600 hover:underline dark:text-brand-500">
          {node.data?.hostname ?? "…"}
        </Link>
      </dd>
    </>
  );
}
