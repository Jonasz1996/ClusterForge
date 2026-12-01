"use client";

import Link from "next/link";
import { Alert } from "@/components/ui";
import { useNotifyNoise } from "@/lib/notify";

// Backlog 245: een gedempt cluster laat het op zijn pagina zien, zodat de
// stilte niet vergeten wordt. Zonder meldingen (404) of zonder demping:
// niets.
export function ClusterMutedBanner({ clusterId }: { clusterId: string }) {
  const q = useNotifyNoise(1);
  const m = q.data?.muted.find((x) => x.event === `cluster:${clusterId}`);
  if (!m) return null;
  const until = m.until
    ? `tot ${new Date(m.until).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" })}`
    : "voor altijd";
  return (
    <Alert kind="info">
      Meldingen over dit cluster zijn gedempt {until}
      {m.since
        ? ` (sinds ${new Date(m.since).toLocaleDateString("nl-BE")})`
        : ""}
      ; kritieke komen toch door.{" "}
      <Link href="/instellingen#meldingen" className="underline">
        Weer aanzetten
      </Link>
    </Alert>
  );
}
