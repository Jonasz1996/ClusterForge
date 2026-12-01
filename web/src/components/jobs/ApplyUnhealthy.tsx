"use client";

import Link from "next/link";
import { Alert } from "@/components/ui";
import { useCluster } from "@/lib/inventory";
import type { Job } from "@/lib/proxmox";

type JobWithSteps = Job & { steps?: { error: string; log: string[] }[] };

// Wat de recepten zeggen als een node na een nieuwe versie niet gezond
// terugkomt (draait-versie: cssthema, VaultX, homepage, Authentik).
const unhealthy = /niet gezond (op|na)|draait niet gezond|antwoordt niet gezond/i;

// applyUnhealthy zegt of een mislukte Toepassen stopte omdat de app na de
// herstart niet gezond werd (backlog 304).
export function applyUnhealthy(job: JobWithSteps): boolean {
  if (job.kind !== "cluster.apply" || job.status !== "failed") return false;
  if (unhealthy.test(job.error ?? "")) return true;
  return (job.steps ?? []).some((s) => unhealthy.test(s.error) || s.log.some((l) => unhealthy.test(l)));
}

// ApplyUnhealthy (backlog 304): na een mislukte herstart op een nieuwe
// versie meteen de weg terug, met de link naar het draaiboek.
export function ApplyUnhealthy({ job }: { job: JobWithSteps }) {
  const cluster = useCluster(job.cluster_id ?? "");
  const slug = cluster.data?.slug;
  return (
    <Alert kind="info">
      <span className="font-medium">De nieuwe versie startte niet gezond.</span> De uitrol stopte op die node; de nodes
      daarna draaien nog de vorige versie. Kijk eerst naar de laatste logregels hieronder.
      <span className="mt-1 block">
        Terug naar de vorige versie: zet bij het cluster <span className="font-medium">Versie</span> terug en kies
        Toepassen. Migreerde de database al, gebruik dan in het draaiboek{" "}
        <span className="font-medium">Back-up van vóór de update terugzetten</span>
        {slug ? (
          <>
            {" "}
            (
            <Link href={`/documentatie?cluster=${encodeURIComponent(slug)}&hoofdstuk=draaiboek`} className="underline">
              draaiboek openen
            </Link>
            )
          </>
        ) : null}
        .
      </span>
    </Alert>
  );
}
