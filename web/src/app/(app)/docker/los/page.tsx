"use client";

import { useDockerRun } from "@/components/docker/common";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { cpath, useDockerHosts, type DockerCall, type DockerHost, type DockerStray } from "@/lib/docker";
import { useIsAdmin } from "@/lib/inventory";

// Losse containers naast ClusterForge (plugin losse-containers, 7/12): op
// een node van een cluster uit een template, containers die niet van
// ClusterForge zijn (cf-…, clusterforge of een beheerde stack). Opruimen
// stopt en verwijdert ze, alleen na bevestiging; nooit vanzelf.
function callsFor(strays: DockerStray[]): DockerCall[] {
  const calls: DockerCall[] = [];
  for (const s of strays) {
    if (s.state === "running" || s.state === "restarting" || s.state === "paused") {
      calls.push({ method: "POST", path: cpath(s.name, "/stop"), ignore_missing: true });
    }
    calls.push({ method: "DELETE", path: cpath(s.name), ignore_missing: true });
  }
  return calls;
}

export default function Page() {
  const isAdmin = useIsAdmin();
  const hostsQ = useDockerHosts();
  const { run, modal } = useDockerRun();
  const hosts = (hostsQ.data?.hosts ?? []).filter((h) => (h.summary?.strays ?? []).length > 0);
  const watched = (hostsQ.data?.hosts ?? []).filter((h) => h.template === "media-platform").length;

  function cleanup(h: DockerHost, strays: DockerStray[], title: string) {
    const names = strays.map((s) => s.name).join(", ");
    void run(h.node_id, h.hostname, callsFor(strays), {
      title,
      what: (
        <>
          Op <b>{h.hostname}</b> stoppen (als ze draaien) en verwijderen: <span className="font-mono break-all">{names}</span>. Hun images en volumes
          blijven staan (die ruim je op bij Opruimen).
        </>
      ),
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Losse containers"
        description="Containers op de nodes van het mediaplatform (cluster uit de template) die niet van ClusterForge zijn, zoals een oude stack van vóór het cluster. Dubbele (dezelfde dienst draait ook via ClusterForge) staan bovenaan. Opruimen gebeurt alleen na bevestiging."
      />
      {hostsQ.isError && <Alert>Docker-nodes lezen mislukt.</Alert>}
      {hostsQ.isLoading && <p className="text-sm text-slate-500">Laden…</p>}
      {!hostsQ.isLoading && hosts.length === 0 && (
        <Alert kind="success">Geen losse containers op de {watched} node(s) van het mediaplatform.</Alert>
      )}
      {hosts.map((h) => {
        const strays = h.summary?.strays ?? [];
        const dubbel = strays.filter((s) => s.duplicate);
        return (
          <Card
            key={h.node_id}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {h.hostname}
                {h.cluster && <span className="text-sm font-normal text-slate-500">{h.cluster}</span>}
                {dubbel.length > 0 && <Badge tone="amber">{dubbel.length} dubbel</Badge>}
              </span>
            }
          >
            <div className="space-y-3">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr>
                    <th className="py-1 pr-3 font-medium">Container</th>
                    <th className="py-1 pr-3 font-medium">Project</th>
                    <th className="py-1 pr-3 font-medium">Image</th>
                    <th className="py-1 pr-3 font-medium">Stand</th>
                    <th className="py-1" />
                  </tr>
                </thead>
                <tbody>
                  {strays.map((s) => (
                    <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5 pr-3 font-mono break-all">
                        {s.name}
                        {s.duplicate && (
                          <span className="ml-2">
                            <Badge tone="amber">dubbel naast {s.duplicate}</Badge>
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 font-mono text-xs">{s.project || "—"}</td>
                      <td className="py-1.5 pr-3 font-mono text-xs break-all">{s.image}</td>
                      <td className="py-1.5 pr-3 text-xs">
                        <Badge tone={s.state === "running" ? (s.duplicate ? "amber" : "blue") : "slate"}>{s.state}</Badge>{" "}
                        <span className="text-slate-500">{s.status}</span>
                      </td>
                      <td className="py-1.5 text-right">
                        {isAdmin && (
                          <Button variant="secondary-danger" onClick={() => cleanup(h, [s], `${s.name} opruimen op ${h.hostname}`)}>
                            Opruimen
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {isAdmin && strays.length > 1 && (
                <div className="flex flex-wrap justify-end gap-2">
                  {dubbel.length > 0 && dubbel.length < strays.length && (
                    <Button variant="secondary-danger" onClick={() => cleanup(h, dubbel, `Dubbele containers opruimen op ${h.hostname}`)}>
                      Alleen de dubbele opruimen ({dubbel.length})
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => cleanup(h, strays, `Losse containers opruimen op ${h.hostname}`)}>
                    Alles opruimen ({strays.length})
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      {modal}
    </div>
  );
}
