"use client";

import Link from "next/link";
import { ago, tableClass, tdClass, thClass } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, PageHeader } from "@/components/ui";
import { useIsAdmin } from "@/lib/inventory";
import { useRunSecUpdates, useSaveSecUpdates, useSecUpdates, type SecUpdateGroup, type SecUpdatesOverview } from "@/lib/security";

// Beveiligingsupdates (plugin, Jonas 13/12): per cluster een automatische
// rolling-ronde met alleen de pakketten die een open, oplosbare CVE dichten.
// KEV-pakketten meteen, de rest in het updatevenster; Proxmox-hosts alleen
// als voorstel.

const stateLabel: Record<SecUpdateGroup["state"], string> = {
  nu: "begint nu",
  klaar: "in het venster",
  wacht: "wacht",
  uit: "uit",
  voorstel: "voorstel",
};
const stateTone: Record<SecUpdateGroup["state"], "green" | "amber" | "slate" | "red"> = {
  nu: "green",
  klaar: "green",
  wacht: "amber",
  uit: "slate",
  voorstel: "amber",
};

export default function SecurityUpdatesPage() {
  const data = useSecUpdates();
  const isAdmin = useIsAdmin();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Beveiligingsupdates"
        description="ClusterForge werkt per cluster alleen de pakketten bij die een open, oplosbare CVE dichten: één node tegelijk, de VIP-houder als laatste na een failover, met een snapshot vooraf als het updatebeleid dat vraagt. Pakketten met een KEV-CVE (actief misbruikt) gaan meteen, de rest in het updatevenster van het cluster (Updates → Automatisch). Proxmox-hosts staan hier alleen als voorstel; OPNsense en TrueNAS doen nooit mee."
      />
      {data.isError && <Alert>Beveiligingsupdates laden mislukte.</Alert>}
      {data.data && (
        <>
          <Settings ov={data.data} isAdmin={isAdmin} />
          <Groups groups={data.data.groups} isAdmin={isAdmin} />
          {data.data.proposals.length > 0 && <Proposals groups={data.data.proposals} />}
        </>
      )}
    </div>
  );
}

function Settings({ ov, isAdmin }: { ov: SecUpdatesOverview; isAdmin: boolean }) {
  const save = useSaveSecUpdates();
  const s = ov.settings;
  return (
    <Card title="Instellingen">
      <div className="space-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={s.kev_now}
            disabled={!isAdmin || save.isPending}
            onChange={(e) => save.mutate({ kev_now: e.target.checked, docker_media: s.docker_media })}
          />
          KEV-pakketten meteen bijwerken (hoogstens elke 6 uur per cluster), niet pas in het venster
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={s.docker_media}
            disabled={!isAdmin || save.isPending}
            onChange={(e) => save.mutate({ kev_now: s.kev_now, docker_media: e.target.checked })}
          />
          Op media-clusters in het venster ook de Docker-images bijwerken en oude images opruimen
        </label>
        {save.isError && <Alert>Bewaren mislukte: {String(save.error)}</Alert>}
      </div>
    </Card>
  );
}

function Groups({ groups, isAdmin }: { groups: SecUpdateGroup[]; isAdmin: boolean }) {
  return (
    <Card title="Clusters met beveiligingsupdates">
      {groups.length === 0 ? (
        <p className="text-sm text-slate-500">Geen open CVE&apos;s met een fix op de nodes.</p>
      ) : (
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Cluster of node</th>
              <th className={thClass}>Pakketten</th>
              <th className={thClass}>Stand</th>
              <th className={thClass}>Laatste ronde</th>
              <th className={thClass} />
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <GroupRow key={g.key} g={g} isAdmin={isAdmin} />
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Packages({ g }: { g: SecUpdateGroup }) {
  return (
    <div className="space-y-1">
      <div>
        {g.packages.length} pakketten, {g.cves} CVE&apos;s
        {g.kev_packages.length > 0 && (
          <span className="ml-2">
            <Badge tone="red">KEV: {g.kev_packages.join(", ")}</Badge>
          </span>
        )}
        {g.docker && (
          <span className="ml-2">
            <Badge tone="slate">Docker-images</Badge>
          </span>
        )}
      </div>
      {g.packages.length > 0 && <div className="text-xs text-slate-500">{g.packages.join(" ")}</div>}
    </div>
  );
}

function GroupRow({ g, isAdmin }: { g: SecUpdateGroup; isAdmin: boolean }) {
  const run = useRunSecUpdates();
  return (
    <tr>
      <td className={tdClass}>
        <div className="font-medium">{g.cluster_id ? <Link href={`/clusters/${g.cluster_id}`}>{g.name}</Link> : g.name}</div>
        <div className="text-xs text-slate-500">{g.nodes.join(", ")}</div>
      </td>
      <td className={tdClass}>
        <Packages g={g} />
      </td>
      <td className={tdClass}>
        <Badge tone={stateTone[g.state]}>{stateLabel[g.state]}</Badge>
        {g.reason && <div className="mt-1 text-xs text-slate-500">{g.reason}</div>}
        {g.state === "klaar" && g.next_start && <div className="text-xs text-slate-500">vanaf {new Date(g.next_start).toLocaleString()}</div>}
      </td>
      <td className={tdClass}>
        {g.last ? (
          <div className="text-xs">
            {ago(g.last.started_at)}
            {g.last.job_id && (
              <>
                {" "}
                · <Link href={`/jobs/${g.last.job_id}`}>taak</Link>
              </>
            )}
            {g.last.note && <div className="text-amber-600">{g.last.note}</div>}
          </div>
        ) : (
          <span className="text-xs text-slate-500">nog geen</span>
        )}
      </td>
      <td className={tdClass}>
        {isAdmin && (g.state === "klaar" || g.state === "nu") && (
          <Button variant="secondary" disabled={run.isPending} onClick={() => run.mutate(g.key)}>
            Nu bijwerken
          </Button>
        )}
        {run.isError && <div className="text-xs text-red-600">{String(run.error)}</div>}
      </td>
    </tr>
  );
}

function Proposals({ groups }: { groups: SecUpdateGroup[] }) {
  return (
    <Card title="Voorstellen voor Proxmox-hosts">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Updates en herstarts van de Proxmox-hosts doe je zelf via <Link href="/proxmox">Proxmox</Link> → Host-updates. ClusterForge toont alleen wat
        er openstaat.
      </p>
      <table className={tableClass}>
        <thead>
          <tr>
            <th className={thClass}>Host</th>
            <th className={thClass}>Pakketten</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.key}>
              <td className={tdClass}>{g.name}</td>
              <td className={tdClass}>
                <Packages g={g} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
