"use client";

import { Alert, Badge, Button, Card } from "@/components/ui";
import { tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { ApiError } from "@/lib/api/client";
import { useProbeCertificates, type CertificateProbeResult } from "@/lib/certificates";

// ProbeCard kijkt live wat een bezoeker echt krijgt: voor elke proxy host
// maakt de server een TLS-verbinding met NPM en leest het certificaat.

const status: Record<CertificateProbeResult["status"], { label: string; tone: "green" | "amber" | "red" | "slate" }> = {
  ok: { label: "In orde", tone: "green" },
  soon: { label: "Binnen 30 dagen", tone: "amber" },
  urgent: { label: "Binnen 7 dagen", tone: "red" },
  expired: { label: "Verlopen", tone: "red" },
  wrong_name: { label: "Verkeerde naam", tone: "red" },
  untrusted: { label: "Niet vertrouwd", tone: "red" },
  error: { label: "Geen antwoord", tone: "slate" },
};

export function ProbeCard() {
  const probe = useProbeCertificates();
  const res = probe.data?.results ?? [];
  const bad = res.filter((r) => r.status !== "ok");
  return (
    <Card title="Live nakijken bij NPM">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Wat een bezoeker echt krijgt: ClusterForge maakt voor elke proxy host met certificaat een verbinding met NPM en leest het certificaat dat
        terugkomt. Zo zie je ook een host die een verkeerd, zelfondertekend of verlopen certificaat toont.
      </p>
      <Button variant="secondary" disabled={probe.isPending} onClick={() => probe.mutate()}>
        {probe.isPending ? "Kijkt na…" : probe.data ? "Opnieuw nakijken" : "Nu nakijken"}
      </Button>
      {probe.isError && (
        <div className="mt-3">
          <Alert>{probe.error instanceof ApiError ? probe.error.message : "Nakijken mislukt."}</Alert>
        </div>
      )}
      {probe.data && (
        <div className="mt-3 space-y-3">
          <Alert kind={bad.length === 0 ? "success" : "error"}>
            {bad.length === 0
              ? `Alle ${res.length} namen tonen een geldig certificaat (NPM op ${probe.data.address}).`
              : `${bad.length} van de ${res.length} namen vragen aandacht (NPM op ${probe.data.address}).`}
          </Alert>
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className={thClass}>Naam</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Wat NPM toont</th>
                </tr>
              </thead>
              <tbody>
                {[...bad, ...res.filter((r) => r.status === "ok")].map((r) => (
                  <tr key={r.name} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className={`${tdClass} font-medium break-all`}>{r.name}</td>
                    <td className={tdClass}>
                      <Badge tone={status[r.status].tone}>{status[r.status].label}</Badge>
                    </td>
                    <td className={tdClass}>
                      {r.not_after && (
                        <div>
                          {r.subject || "?"} van {r.issuer || "?"}, tot{" "}
                          {new Date(r.not_after).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric" })}
                        </div>
                      )}
                      {r.error && <div className="text-xs text-red-700 dark:text-red-300">{r.error}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
