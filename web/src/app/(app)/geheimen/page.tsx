"use client";

import Link from "next/link";
import { Empty, QueryState, ago, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { useIsAdmin } from "@/lib/inventory";
import { useSecretInventory, type SecretInventoryItem } from "@/lib/secrets";

// Geheimen (module 17): alles wat ClusterForge versleuteld bewaart, zonder
// waarde, met of de masterkey van nu het nog opent. Nooit wachtwoorden in
// templates: wat een template nodig heeft, maakt ClusterForge zelf aan en
// staat hier per cluster.

const statusBadge: Record<SecretInventoryItem["status"], { label: string; tone: "green" | "red" | "amber" }> = {
  ok: { label: "In orde", tone: "green" },
  other_key: { label: "Andere masterkey", tone: "red" },
  no_key: { label: "Geen masterkey", tone: "amber" },
};

export default function SecretsPage() {
  const isAdmin = useIsAdmin();
  const q = useSecretInventory(isAdmin);
  const d = q.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Geheimen"
        description="Alles wat ClusterForge versleuteld bewaart: tokens van koppelingen, wachtwoorden en de geheimen die templates zelf aanmaakten. Je ziet nooit een waarde, alleen waar het staat, sinds wanneer, en of de masterkey van nu het opent."
      />
      {!isAdmin && <Alert kind="info">Alleen een beheerder ziet deze lijst.</Alert>}
      {isAdmin && (
        <QueryState q={q}>
          {d && !d.master_key && (
            <Alert>
              De server heeft geen masterkey (CF_MASTER_KEY of CF_MASTER_KEY_FILE). Zonder kan ClusterForge geen enkel geheim openen of bewaren.
            </Alert>
          )}
          {d && d.other_key > 0 && (
            <Alert>
              {d.other_key === 1 ? "Eén geheim is" : `${d.other_key} geheimen zijn`} met een andere masterkey versleuteld. ClusterForge kan
              {d.other_key === 1 ? " het" : " ze"} niet meer openen: zet de oude CF_MASTER_KEY terug, of vul {d.other_key === 1 ? "het" : "ze"} opnieuw in via de
              link.
            </Alert>
          )}
          {d && d.other_key === 0 && d.master_key && d.items.length > 0 && (
            <Alert kind="success">Alle {d.items.length} geheimen zijn met de masterkey van nu te openen.</Alert>
          )}
          {d && d.old > 0 && (
            <Alert kind="info">
              {d.old === 1 ? "Eén token van een koppeling is" : `${d.old} tokens van koppelingen zijn`} ouder dan een jaar. Vernieuwen is
              goede gewoonte: maak een nieuw token aan in het andere systeem en vul het in via de link.
            </Alert>
          )}
          <Card title="Lijst">
            {!d || d.items.length === 0 ? (
              <Empty>ClusterForge bewaart nog geen geheimen.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className={thClass}>Onderdeel</th>
                      <th className={thClass}>Geheim</th>
                      <th className={thClass}>Gezet</th>
                      <th className={thClass}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((it, i) => (
                      <tr key={`${it.area}-${it.cluster ?? ""}-${it.name}-${i}`} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <td className={tdClass}>
                          <Link href={it.link} className="text-brand-600 hover:underline dark:text-sky-300">
                            {it.cluster ? `Cluster ${it.cluster}` : it.area}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <div className="font-medium break-all">
                            {it.name}
                            {it.count > 1 && <span className="font-normal text-slate-500"> ({it.count})</span>}
                          </div>
                          <div className="text-xs text-slate-500">{it.what}</div>
                        </td>
                        <td className={tdClass}>
                          {it.since ? (
                            <>
                              <div>{new Date(it.since).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric" })}</div>
                              <div className="text-xs text-slate-500">{ago(it.since)}</div>
                            </>
                          ) : (
                            <span className="text-slate-500">onbekend</span>
                          )}
                        </td>
                        <td className={tdClass}>
                          <div className="flex flex-wrap gap-1">
                            <Badge tone={statusBadge[it.status].tone}>{statusBadge[it.status].label}</Badge>
                            {it.other > 0 && it.count > 1 && <Badge tone="red">{it.other} van {it.count}</Badge>}
                            {it.old && <Badge tone="amber">Ouder dan een jaar</Badge>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </QueryState>
      )}
    </div>
  );
}
