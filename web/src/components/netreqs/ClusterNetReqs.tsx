"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card, Textarea } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { netLines, useNetCluster, useNetClusterSave } from "@/lib/netreqs";
import { usePlugins } from "@/lib/plugins";

// Firewall-vereisten van een cluster (plugin firewallvereisten, 7/12): wat de
// rollen op de firewall nodig hebben, de open punten per firewall en de extra
// vereisten (YAML: rol → network-blok, of * voor alle rollen).

const example = `# Voorbeeld: rol → blok (of * voor alle rollen)
node:
  egress_fqdn: [api.example.org]
  egress_ports:
    - {proto: tcp, port: 587, to: smtp-relay.brevo.com}
  ingress_lan:
    - {proto: tcp, port: 8080, note: webinterface}
  wan_forward:
    - {proto: udp, port: 3478, note: TURN}
  publish_npm:
    - {port: 8086}
`;

export function ClusterNetReqsCard({ clusterId, isAdmin }: { clusterId: string; isAdmin: boolean }) {
  const plugins = usePlugins().data;
  const off = plugins?.some((p) => (p.key === "firewallvereisten" || p.key === "opnsense") && !p.enabled) ?? false;
  const q = useNetCluster(clusterId, !off);
  const save = useNetClusterSave(clusterId);
  const [edit, setEdit] = useState<string | null>(null);
  if (off) return null;
  const d = q.data;
  return (
    <Card title="Firewall-vereisten">
      {q.isError && <Alert>{q.error instanceof ApiError ? q.error.message : "Laden mislukte."}</Alert>}
      {d?.skipped && <p className="text-sm text-slate-500">{d.skipped}</p>}
      {d && !d.skipped && (
        <div className="space-y-3 text-sm">
          {d.app.error && <Alert>{d.app.error}</Alert>}
          {d.app.roles.map((r) => {
            const lines = netLines(r.network);
            return (
              <div key={r.name}>
                <div className="font-medium">
                  Rol {r.name} {r.source && <span className="text-xs font-normal text-slate-500">uit {r.source}</span>}
                </div>
                {lines.length === 0 ? (
                  <p className="text-xs text-slate-500">Niets eigen; alleen de basis (registries, GitHub, CrowdSec …) als die aan staat.</p>
                ) : (
                  <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300">
                    {lines.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          {d.open.map((o) => (
            <div key={o.firewall_key} className="text-xs">
              <Badge tone={o.count ? "amber" : "green"}>{o.count ? `${o.count} open` : "in orde"}</Badge>{" "}
              <Link className="underline" href={`/opnsense/vereisten?fw=${o.firewall_key}`}>
                op {o.firewall}
              </Link>{" "}
              <span className="text-slate-500">({new Date(o.checked_at).toLocaleString("nl-BE")})</span>
            </div>
          ))}
          {d.open.length === 0 && (
            <p className="text-xs text-slate-500">
              Nog niet vergeleken met een firewall; zie <Link className="underline" href="/opnsense/vereisten">OPNsense → Vereisten</Link>.
            </p>
          )}
          {isAdmin && edit === null && (
            <Button variant="secondary" onClick={() => setEdit(d.extra || example)}>
              Extra vereisten {d.extra ? "wijzigen" : "toevoegen"}
            </Button>
          )}
          {!isAdmin && d.extra && <pre className="text-xs whitespace-pre-wrap">{d.extra}</pre>}
          {edit !== null && (
            <div className="space-y-2">
              <Textarea rows={12} className="font-mono text-xs" value={edit} onChange={(e) => setEdit(e.target.value)} />
              <div className="flex gap-2">
                <Button
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate(edit.trim() === example.trim() ? "" : edit, {
                      onSuccess: () => {
                        setEdit(null);
                        toast("Bewaard.");
                      },
                      onError: (e) => toast(e instanceof ApiError ? e.message : "Bewaren mislukte.", "error"),
                    })
                  }
                >
                  Bewaren
                </Button>
                <Button variant="ghost" onClick={() => setEdit(null)}>
                  Annuleren
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
