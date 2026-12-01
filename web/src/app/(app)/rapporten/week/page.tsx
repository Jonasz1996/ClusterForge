"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  EnvBadge,
  QueryState,
  tableClass,
  tdClass,
  thClass,
} from "@/components/inventory/bits";
import { Badge, Button, Card, PageHeader, Select } from "@/components/ui";
import { formatWhen } from "@/lib/docs";
import { call } from "@/lib/replace";
import { duration } from "@/lib/verify";

// Wekelijks rapport (backlog 2): uptime, updates, back-ups en schijven van
// één week op één afdrukbare pagina. "Deze week" op de startpagina is de
// werklijst; dit is het verslag in cijfers.

type Line = {
  tone: string;
  title: string;
  detail?: string;
  href?: string;
  at?: string;
};
type Uptime = {
  cluster_id: string;
  name: string;
  slug: string;
  env: string;
  percent: number;
  down_seconds: number;
  degraded_seconds: number;
  outages: number;
  status: string;
};
type Disk = {
  kind: "node" | "storage" | "ssd";
  name: string;
  where?: string;
  percent: number;
  detail?: string;
  href?: string;
};
type LastTest = {
  cluster_id: string;
  name: string;
  result: "pass" | "warning" | "fail" | "error";
  at: string;
  old: boolean;
};

type WeekReport = {
  from: string;
  to: string;
  complete: boolean;
  generated_at: string;
  uptime: Uptime[];
  updates: {
    succeeded: number;
    failed: Line[];
    pending_nodes: number;
    pending_total: number;
    pending_security: number;
    reboot: string[];
    // Backlog 154: update-snapshots die nog bestaan.
    snapshots?: number;
    snapshots_old?: number;
  };
  backups: {
    made: number;
    made_bytes: number;
    verify_pass: number;
    verify_warning: number;
    verify_failed: number;
    fresh: number;
    problems: Line[];
    // Backlog 180: per cluster de laatste back-upcontrole.
    clusters?: LastTest[];
  };
  disks: Disk[];
  // Backlog 33: wat vol loopt en de beveiliging van de week.
  capacity?: {
    kind: "node" | "storage" | "memory" | "cpu" | "pbs";
    label: string;
    location: string;
    href: string;
    percent: number;
    days_left: number;
  }[];
  capacity_weeks?: number;
  // Backlog 73: wegzettingen en herinneringen in Wat moet ik doen.
  attention?: { snoozed: number; reminded: number; lines: Line[] };
  // Backlog 80: kop van de hashketen over het logboek.
  chain?: { head: string; seq: number };
  // Backlog 98: gebruik per API-token.
  api?: {
    name: string;
    // Backlog 119: "import" voor een importsleutel (cfi_).
    kind?: "api" | "import";
    requests: number;
    new_ips: number;
    limited_hours: number;
    revoked: boolean;
  }[];
  // Backlog 144: logins per gebruiker.
  logins?: {
    username: string;
    logins: number;
    failed: number;
    new_ips: number;
    ips: string[];
  }[];
  // Backlog 188: per cluster de laatste failovertest.
  failover_tests?: LastTest[];
  // Backlog 309: actieve beheerders zonder 2FA, de stand nu.
  admins_no_2fa?: string[];
  // Backlog 350: break-glass al 90 dagen niet getest, de stand nu.
  break_glass_untested?: string[];
  accounts?: {
    tone: string;
    title: string;
    detail?: string;
    href?: string;
    at?: string;
  }[];
  // Backlog 361: het zelfherstel van MariaDB per cluster.
  db_stuck?: { cluster: string; detected: number; killed: number; restarted: number; alarms: number; upgrades_failed: number }[];
  break_glass?: {
    tone: string;
    title: string;
    detail?: string;
    href?: string;
    at?: string;
  }[];
  // Backlog 298: Toepassen en de snapshots vooraf.
  rollouts?: {
    total: number;
    succeeded: number;
    failed: number;
    clusters: number;
    snapshots: number;
    snapshot_failed: number;
    lines: Line[];
    failed_by_cluster?: { cluster: string; failed: number; total: number }[];
    // Backlog 353: duur van de geslaagde Toepassen per cluster.
    durations?: { cluster: string; count: number; avg_seconds: number; max_seconds: number }[];
  };
  // Backlog 187: Zabbix-problemen van de week.
  zabbix?: {
    started: Record<string, number>;
    resolved: number;
    longest: Line[];
  };
  // Backlog 179: blokkades van inloggen in de week.
  login_blocks?: {
    total: number;
    by_user: number;
    by_ip: number;
    top: { kind: "user" | "ip"; key: string; count: number }[];
  };
  security?: {
    new: number;
    critical: number;
    high: number;
    resolved: number;
    open: number;
    top: Line[];
  };
  weeks: string[];
  // Backlog 47: de kerncijfers naast die van de week ervoor.
  compare?: { this: Totals; previous: Totals };
};
type Totals = {
  uptime_avg: number;
  outages: number;
  down_seconds: number;
  updates_ok: number;
  updates_failed: number;
  backups_made: number;
  verify_failed: number;
  security_new: number;
  security_resolved: number;
};

const linkClass =
  "text-brand-600 hover:underline dark:text-sky-300 print:text-inherit print:no-underline";

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("nl-BE", {
    day: "numeric",
    month: "long",
  });
}

function weekLabel(monday: string) {
  const d = new Date(`${monday}T12:00:00`);
  const end = new Date(d);
  end.setDate(d.getDate() + 6);
  return `${d.toLocaleDateString("nl-BE", { day: "numeric", month: "short" })} – ${end.toLocaleDateString("nl-BE", { day: "numeric", month: "short", year: "numeric" })}`;
}

function gib(bytes: number) {
  return bytes >= 1 << 40
    ? `${(bytes / (1 << 40)).toFixed(1)} TiB`
    : `${Math.round(bytes / (1 << 30))} GiB`;
}

export default function WeekReportPage() {
  return (
    <Suspense>
      <WeekReportInner />
    </Suspense>
  );
}

function WeekReportInner() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const week = params.get("week") ?? "";
  const q = useQuery({
    queryKey: ["week-report", week],
    queryFn: () =>
      call<WeekReport>("GET", `/week-report${week ? `?week=${week}` : ""}`),
  });
  const r = q.data;
  const shown = r ? r.from.slice(0, 10) : week;
  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="Weekrapport"
          description="Hoe de week verliep: uptime per cluster, updates, back-ups, schijven, wat vol loopt en de beveiliging. Afdrukken (of bewaren als PDF via de browser) zet elk onderdeel op een eigen A4. Elke maandag om 8 uur kan er een melding met de link komen (Instellingen → Meldingen)."
          actions={
            <>
              <Select
                aria-label="Week"
                value={shown}
                onChange={(e) =>
                  router.replace(`${pathname}?week=${e.target.value}`)
                }
                className="w-64"
              >
                {(r?.weeks ?? []).map((w) => (
                  <option key={w} value={w}>
                    {weekLabel(w)}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                onClick={() => window.print()}
                disabled={!r}
              >
                Afdrukken
              </Button>
              {r && (
                <a
                  href={`/api/v1/week-report?format=csv&week=${week}`}
                  download
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-brand-500 dark:border-slate-600 dark:text-slate-200 print:hidden"
                >
                  CSV
                </a>
              )}
            </>
          }
        />
      </div>
      <QueryState q={q}>{r && <Report r={r} />}</QueryState>
    </div>
  );
}

// Backlog 26: afgedrukt staat elk onderdeel op een eigen A4, met bovenaan
// welke week het is, zodat één blad op zichzelf te bewaren of door te
// sturen is.
function PrintHead({ r, part }: { r: WeekReport; part: number }) {
  const to = new Date(new Date(r.to).getTime() - 1);
  return (
    <p className="mb-3 hidden text-xs text-slate-500 print:block">
      Weekrapport ClusterForge · week van {dayLabel(r.from)} tot{" "}
      {dayLabel(to.toISOString())} · blad {part} van 6
    </p>
  );
}

function Report({ r }: { r: WeekReport }) {
  const to = new Date(new Date(r.to).getTime() - 1);
  return (
    <article className="space-y-6 print:space-y-0">
      <section className="space-y-6">
        <header>
          <h2 className="text-xl font-semibold tracking-tight">
            Week van {dayLabel(r.from)} tot {dayLabel(to.toISOString())}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {r.complete
              ? "Volledige week."
              : "De week loopt nog: de cijfers gaan tot nu."}{" "}
            Berekend op {formatWhen(r.generated_at)}. Openstaande updates, verse
            back-ups en schijven zijn de stand van nu.
          </p>
        </header>
        {r.compare && <CompareCard r={r} c={r.compare} />}
        <UptimeCard r={r} />
      </section>
      <div className="grid gap-6 lg:grid-cols-2 print:block">
        <section className="print:break-before-page">
          <PrintHead r={r} part={2} />
          <UpdatesCard r={r} />
        </section>
        <section className="print:break-before-page">
          <PrintHead r={r} part={3} />
          <BackupsCard r={r} />
        </section>
      </div>
      <section className="print:break-before-page">
        <PrintHead r={r} part={4} />
        <DisksCard r={r} />
      </section>
      <section className="print:break-before-page">
        <PrintHead r={r} part={5} />
        <CapacityCard r={r} />
      </section>
      <section className="print:break-before-page">
        <PrintHead r={r} part={6} />
        <SecurityCard r={r} />
        {(r.failover_tests ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Failovertests">
              <LastTestsTable
                items={r.failover_tests ?? []}
                what="Laatste test"
              />
            </Card>
          </div>
        )}
        {r.zabbix &&
          (Object.values(r.zabbix.started).some((n) => n > 0) ||
            r.zabbix.resolved > 0) && (
            <div className="mt-6">
              <ZabbixWeekCard z={r.zabbix} />
            </div>
          )}
        {r.rollouts &&
          (r.rollouts.total > 0 || r.rollouts.snapshot_failed > 0) && (
            <div className="mt-6">
              <RolloutsWeekCard ro={r.rollouts} />
            </div>
          )}
        <div className="mt-6">
          <AttentionWeekCard r={r} />
        </div>
        {(r.api ?? []).length > 0 && (
          <div className="mt-6">
            <ApiWeekCard items={r.api ?? []} />
          </div>
        )}
        {(r.logins ?? []).length > 0 && (
          <div className="mt-6">
            <LoginsWeekCard items={r.logins ?? []} />
          </div>
        )}
        {(r.db_stuck ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Vastgelopen MariaDB">
              <ul className="space-y-1 text-sm">
                {(r.db_stuck ?? []).map((d) => (
                  <li key={d.cluster} className={d.alarms > 0 ? "text-red-600 dark:text-red-400" : ""}>
                    {d.cluster || "zonder cluster"}: {d.detected} keer vastgelopen{" "}
                    <span className="text-slate-500">
                      ({d.killed} query afgebroken, {d.restarted} herstart, {d.alarms} alarm
                      {d.upgrades_failed > 0 && `, ${d.upgrades_failed} mariadb-upgrade mislukt`})
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
        {(r.accounts ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Accounts gewijzigd">
              <ul className="space-y-1 text-sm">
                {(r.accounts ?? []).map((l, i) => (
                  <li key={i}>
                    {l.title}{" "}
                    <span className="text-slate-500">
                      {l.detail}
                      {l.at && ` (${new Date(l.at).toLocaleString("nl-BE")})`}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
        {(r.break_glass ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Break-glass gebruikt">
              <ul className="space-y-1 text-sm">
                {(r.break_glass ?? []).map((l, i) => (
                  <li key={i}>
                    <span className="font-medium text-red-700 dark:text-red-300">
                      {l.title}
                    </span>{" "}
                    {l.detail}
                    {l.at && (
                      <span className="text-slate-500">
                        {" "}
                        ({new Date(l.at).toLocaleString("nl-BE")})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Was een login niet gepland, schakel het account dan uit bij
                Instellingen → Accounts en kijk in het logboek.
              </p>
            </Card>
          </div>
        )}
        {(r.break_glass_untested ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Break-glass niet getest">
              <p className="text-sm">
                Al 90 dagen geen login (de stand nu):{" "}
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {(r.break_glass_untested ?? []).join(", ")}
                </span>
                . Meld eens aan in een privévenster om te zien dat wachtwoord en 2FA nog werken.
              </p>
            </Card>
          </div>
        )}
        {(r.admins_no_2fa ?? []).length > 0 && (
          <div className="mt-6">
            <Card title="Tweestapsverificatie">
              <p className="text-sm">
                Zonder 2FA (beheerders, de stand nu):{" "}
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {(r.admins_no_2fa ?? []).join(", ")}
                </span>
                . Zet 2FA aan bij Instellingen → Tweestapsverificatie.
              </p>
            </Card>
          </div>
        )}
        {(r.login_blocks?.total ?? 0) > 0 && r.login_blocks && (
          <div className="mt-6">
            <LoginBlocksWeekCard b={r.login_blocks} />
          </div>
        )}
      </section>
    </article>
  );
}

function pctTone(p: number) {
  return p >= 99.9 ? "green" : p >= 99 ? "amber" : "red";
}

function UptimeCard({ r }: { r: WeekReport }) {
  return (
    <Card title="Uptime per cluster">
      {r.uptime.length === 0 ? (
        <p className="text-sm text-slate-500">Er waren nog geen clusters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead className="border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className={thClass}>Cluster</th>
                <th className={thClass}>Uptime</th>
                <th className={thClass}>Plat</th>
                <th className={thClass}>Verminderd</th>
                <th className={thClass}>Keren plat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {r.uptime.map((u) => (
                <tr key={u.cluster_id}>
                  <td className={tdClass}>
                    <Link
                      href={`/clusters/detail?id=${u.cluster_id}`}
                      className={linkClass}
                    >
                      {u.name}
                    </Link>{" "}
                    <EnvBadge env={u.env} />
                  </td>
                  <td className={tdClass}>
                    <Badge tone={pctTone(u.percent)}>
                      {u.percent >= 99.995 ? "100" : u.percent.toFixed(2)} %
                    </Badge>
                  </td>
                  <td className={tdClass}>
                    {u.down_seconds > 0 ? duration(u.down_seconds) : "–"}
                  </td>
                  <td className={tdClass}>
                    {u.degraded_seconds > 0
                      ? duration(u.degraded_seconds)
                      : "–"}
                  </td>
                  <td className={tdClass}>{u.outages || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Uptime is de tijd dat het cluster niet plat lag, volgens de
        statusberekening van ClusterForge. Verminderd telt niet als plat.
      </p>
    </Card>
  );
}

function Lines({ items }: { items: Line[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {items.map((l, i) => (
        <li key={i}>
          {l.tone === "snoozed" ? (
            <Badge tone="slate">weggezet</Badge>
          ) : (
            <Badge tone={l.tone === "red" ? "red" : "amber"}>
              {l.tone === "red" ? "fout" : "let op"}
            </Badge>
          )}{" "}
          {l.href ? (
            <Link href={l.href} className={linkClass}>
              {l.title}
            </Link>
          ) : (
            l.title
          )}
          {l.detail && (
            <span className="block text-xs text-slate-500">{l.detail}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "green" | "amber" | "red";
}) {
  const color =
    tone === "red"
      ? "text-red-700 dark:text-red-300"
      : tone === "amber"
        ? "text-amber-700 dark:text-amber-300"
        : "";
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function UpdatesCard({ r }: { r: WeekReport }) {
  const u = r.updates;
  return (
    <Card title="Updates">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Gelukt" value={u.succeeded} />
        <Stat
          label="Mislukt"
          value={u.failed.length}
          tone={u.failed.length > 0 ? "red" : undefined}
        />
        <Stat label="Nog klaar (nodes)" value={u.pending_nodes} />
        <Stat
          label="Beveiliging"
          value={u.pending_security}
          tone={u.pending_security > 0 ? "amber" : undefined}
        />
      </div>
      {u.reboot.length > 0 && (
        <p className="mt-3 text-sm">Herstart nodig: {u.reboot.join(", ")}.</p>
      )}
      {(u.snapshots ?? 0) > 0 && (
        <p className="mt-3 text-sm">
          {u.snapshots === 1
            ? "1 update-snapshot staat er nog"
            : `${u.snapshots} update-snapshots staan er nog`}
          {(u.snapshots_old ?? 0) > 0 && (
            <span className="text-amber-700 dark:text-amber-300">
              , {u.snapshots_old} ouder dan twee weken
            </span>
          )}
          .{" "}
          <Link
            href="/updates/snapshots"
            className={`${linkClass} print:hidden`}
          >
            Opruimen
          </Link>
        </p>
      )}
      <Lines items={u.failed} />
      <p className="mt-3 text-xs print:hidden">
        <Link href="/updates" className={linkClass}>
          Naar Updates
        </Link>
      </p>
    </Card>
  );
}

function BackupsCard({ r }: { r: WeekReport }) {
  const b = r.backups;
  const verified = b.verify_pass + b.verify_warning + b.verify_failed;
  return (
    <Card title="Back-ups">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Gemaakt" value={b.made} />
        <Stat label="Grootte" value={gib(b.made_bytes)} />
        <Stat
          label="Controles geslaagd"
          value={verified ? `${b.verify_pass} van ${verified}` : "geen"}
          tone={b.verify_failed > 0 ? "red" : undefined}
        />
        <Stat label="VM's met verse back-up" value={b.fresh} />
      </div>
      <Lines items={b.problems} />
      {(b.clusters ?? []).length > 0 && (
        <LastTestsTable items={b.clusters ?? []} what="Laatste controle" />
      )}
      <p className="mt-3 text-xs print:hidden">
        <Link href="/back-ups" className={linkClass}>
          Naar Back-ups
        </Link>
      </p>
    </Card>
  );
}

const verifyWords = {
  pass: "geslaagd",
  warning: "waarschuwing",
  fail: "mislukt",
  error: "fout",
} as const;

const diskKinds: Record<Disk["kind"], string> = {
  node: "Node",
  storage: "Proxmox-opslag",
  ssd: "SSD-slijtage",
};

function DisksCard({ r }: { r: WeekReport }) {
  return (
    <Card title="Schijven">
      {r.disks.length === 0 ? (
        <p className="text-sm text-slate-500">
          Geen schijf boven 75 % en geen SSD met veel slijtage of een
          SMART-fout.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead className="border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className={thClass}>Soort</th>
                <th className={thClass}>Naam</th>
                <th className={thClass}>Waar</th>
                <th className={thClass}>Bezet of versleten</th>
                <th className={thClass}>Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {r.disks.map((d, i) => (
                <tr key={i}>
                  <td className={tdClass}>{diskKinds[d.kind]}</td>
                  <td className={tdClass}>
                    {d.href ? (
                      <Link href={d.href} className={linkClass}>
                        {d.name}
                      </Link>
                    ) : (
                      d.name
                    )}
                  </td>
                  <td className={tdClass}>{d.where}</td>
                  <td className={tdClass}>
                    <Badge
                      tone={
                        d.percent >= 90
                          ? "red"
                          : d.percent >= 80
                            ? "amber"
                            : "slate"
                      }
                    >
                      {Math.round(d.percent)} %
                    </Badge>
                  </td>
                  <td className={`${tdClass} text-xs text-slate-500`}>
                    {d.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const capKinds: Record<string, string> = {
  node: "Bestandssysteem",
  storage: "Proxmox-opslag",
  memory: "Geheugen",
  cpu: "CPU",
  pbs: "PBS-datastore",
};

function CapacityCard({ r }: { r: WeekReport }) {
  const items = r.capacity ?? [];
  const weeks = r.capacity_weeks ?? 4;
  return (
    <Card title="Capaciteit">
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">
          Volgens de trend zit niets binnen {weeks}{" "}
          {weeks === 1 ? "week" : "weken"} vol (schijven en geheugen van de
          Proxmox-hosts).
        </p>
      ) : (
        <div className="overflow-x-auto">
          <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">
            Volgens de trend vol binnen {weeks} {weeks === 1 ? "week" : "weken"}{" "}
            (stand van nu).
          </p>
          <table className={tableClass}>
            <thead className="border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className={thClass}>Soort</th>
                <th className={thClass}>Naam</th>
                <th className={thClass}>Waar</th>
                <th className={thClass}>Bezet</th>
                <th className={thClass}>Vol over</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((c, i) => (
                <tr key={i}>
                  <td className={tdClass}>{capKinds[c.kind] ?? c.kind}</td>
                  <td className={tdClass}>
                    <Link
                      href={c.href || "/onderhoud/capaciteit"}
                      className={linkClass}
                    >
                      {c.label}
                    </Link>
                  </td>
                  <td className={tdClass}>{c.location}</td>
                  <td className={tdClass}>{Math.round(c.percent)} %</td>
                  <td className={tdClass}>
                    <Badge tone={c.days_left <= 7 ? "red" : "amber"}>
                      {Math.max(0, Math.round(c.days_left))} dagen
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs print:hidden">
        <Link href="/onderhoud/capaciteit" className={linkClass}>
          Naar Capaciteit
        </Link>
      </p>
    </Card>
  );
}

function SecurityCard({ r }: { r: WeekReport }) {
  const sec = r.security ?? {
    new: 0,
    critical: 0,
    high: 0,
    resolved: 0,
    open: 0,
    top: [],
  };
  return (
    <Card title="Beveiliging">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          label="Nieuwe bevindingen"
          value={sec.new}
          tone={
            sec.critical + sec.high > 0
              ? "red"
              : sec.new > 0
                ? "amber"
                : undefined
          }
        />
        <Stat
          label="Kritiek of hoog"
          value={sec.critical + sec.high}
          tone={sec.critical + sec.high > 0 ? "red" : undefined}
        />
        <Stat
          label="Opgelost"
          value={sec.resolved}
          tone={sec.resolved > 0 ? "green" : undefined}
        />
        <Stat label="Nu open" value={sec.open} />
      </div>
      <Lines items={sec.top} />
      <p className="mt-3 text-xs print:hidden">
        <Link href="/kwetsbaarheden" className={linkClass}>
          Naar Kwetsbaarheden
        </Link>
      </p>
    </Card>
  );
}

// AttentionWeekCard: wat weggezet werd en waarvoor een herinnering ging
// (backlog 73). Veel wegzettingen zijn een teken dat een regel te luid is.
function AttentionWeekCard({ r }: { r: WeekReport }) {
  const a = r.attention ?? { snoozed: 0, reminded: 0, lines: [] };
  return (
    <Card title="Wat moet ik doen">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Weggezet" value={a.snoozed} />
        <Stat
          label="Herinneringen"
          value={a.reminded}
          tone={a.reminded > 0 ? "amber" : undefined}
        />
      </div>
      <Lines items={a.lines} />
      <p className="mt-3 text-xs text-slate-500">
        Een herinnering gaat naar de meldingen als een rode regel te lang
        openstaat. Wordt dezelfde regel vaak weggezet, kijk dan of hij echt iets
        zegt.
      </p>
      {r.chain?.head && (
        <p className="mt-2 text-xs break-all text-slate-500">
          Kop van de logboekketen na zegel {r.chain.seq}:{" "}
          <code className="font-mono">{r.chain.head}</code>. Bewaar het
          afgedrukte rapport of de weekmelding: zo valt een herrekend logboek
          later op.
        </p>
      )}
    </Card>
  );
}

// RolloutsWeekCard: hoe vaak Toepassen liep, hoe het afliep en de
// snapshots vooraf (backlog 298).
function RolloutsWeekCard({ ro }: { ro: NonNullable<WeekReport["rollouts"]> }) {
  return (
    <Card title="Toepassen">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Keer" value={ro.total} />
        <Stat
          label="Mislukt"
          value={ro.failed}
          tone={ro.failed > 0 ? "red" : undefined}
        />
        <Stat label="Snapshots vooraf" value={ro.snapshots} />
        <Stat
          label="Snapshots mislukt"
          value={ro.snapshot_failed}
          tone={ro.snapshot_failed > 0 ? "amber" : undefined}
        />
      </div>
      {(ro.failed_by_cluster ?? []).length > 0 && (
        <p className="mt-3 text-sm">
          Mislukt per cluster:{" "}
          {(ro.failed_by_cluster ?? [])
            .map((c) => `${c.cluster} ${c.failed} van ${c.total}`)
            .join(", ")}
          .
        </p>
      )}
      {(ro.durations ?? []).length > 0 && (
        <p className="mt-3 text-sm">
          Duur (gemiddeld, langste):{" "}
          {(ro.durations ?? [])
            .map((d) => `${d.cluster} ${mins(d.avg_seconds)} / ${mins(d.max_seconds)}`)
            .join(", ")}
          .
        </p>
      )}
      <Lines items={ro.lines} />
      <p className="mt-3 text-xs text-slate-500">
        {ro.succeeded} gelukt op {ro.clusters}{" "}
        {ro.clusters === 1 ? "cluster" : "clusters"}. Snapshots bekijk en zet je
        terug bij Updates → Snapshots.
      </p>
    </Card>
  );
}

// mins: seconden als "45 s" of "3,5 min".
function mins(sec: number): string {
  return sec < 60 ? `${Math.round(sec)} s` : `${(sec / 60).toLocaleString("nl-BE", { maximumFractionDigits: 1 })} min`;
}

// ApiWeekCard: per API-token hoeveel het gevraagd werd (backlog 98), met
// nieuwe adressen en uren waarin het geremd werd.
function ApiWeekCard({ items }: { items: NonNullable<WeekReport["api"]> }) {
  return (
    <Card title="API-tokens en importsleutels">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Token</th>
            <th className="py-1 pr-3 text-right font-medium">Aanvragen</th>
            <th className="py-1 pr-3 text-right font-medium">
              Nieuwe adressen
            </th>
            <th className="py-1 text-right font-medium">Uren geremd</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((a, i) => (
            <tr key={`${a.name}-${i}`}>
              <td className="py-1 pr-3">
                {a.revoked ? (
                  <span className="text-slate-500">{a.name}</span>
                ) : (
                  a.name
                )}
                {a.kind === "import" && (
                  <span className="ml-1 text-xs text-slate-500">
                    (importsleutel)
                  </span>
                )}
              </td>
              <td className="py-1 pr-3 text-right tabular-nums">
                {a.requests.toLocaleString("nl-BE")}
              </td>
              <td
                className={`py-1 pr-3 text-right tabular-nums ${a.new_ips > 0 ? "text-amber-700 dark:text-amber-300" : ""}`}
              >
                {a.new_ips}
              </td>
              <td
                className={`py-1 text-right tabular-nums ${a.limited_hours > 0 ? "text-amber-700 dark:text-amber-300" : ""}`}
              >
                {a.limited_hours}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-500">
        Een nieuw adres staat ook in het logboek. Een token dat vaak geremd
        wordt, vraagt te snel; geef het de ruime rem of laat het minder vaak
        vragen.
      </p>
    </Card>
  );
}

// LoginsWeekCard: per gebruiker de logins van de week (backlog 144), met
// mislukte pogingen en logins vanaf een nieuw adres.
function LoginsWeekCard({
  items,
}: {
  items: NonNullable<WeekReport["logins"]>;
}) {
  return (
    <Card title="Logins">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Gebruiker</th>
            <th className="py-1 pr-3 text-right font-medium">Logins</th>
            <th className="py-1 pr-3 text-right font-medium">Mislukt</th>
            <th className="py-1 text-right font-medium">Nieuw adres</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((l) => (
            <tr key={l.username}>
              <td className="py-1 pr-3">{l.username}</td>
              <td className="py-1 pr-3 text-right tabular-nums">{l.logins}</td>
              <td
                className={`py-1 pr-3 text-right tabular-nums ${l.failed > 0 ? "text-amber-700 dark:text-amber-300" : ""}`}
              >
                {l.failed}
              </td>
              <td
                className={`py-1 text-right tabular-nums ${l.new_ips > 0 ? "text-amber-700 dark:text-amber-300" : ""}`}
                title={l.ips.join(", ")}
              >
                {l.new_ips}
                {l.ips.length > 0 && (
                  <span className="ml-1 text-xs text-slate-500">
                    ({l.ips.join(", ")})
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-500">
        Mislukte pogingen op een naam die niet bestaat staan hier niet; die vind
        je in het logboek. Herken je een nieuw adres niet, wijzig dan je
        wachtwoord en beëindig de andere sessies.
      </p>
    </Card>
  );
}

// CompareCard zet de kerncijfers naast die van de week ervoor (backlog 47).
// better zegt of meer beter is; zo kleurt het verschil groen of rood.
function CompareCard({
  r,
  c,
}: {
  r: WeekReport;
  c: { this: Totals; previous: Totals };
}) {
  const rows: {
    label: string;
    key: keyof Totals;
    better: "up" | "down";
    fmt?: (v: number) => string;
  }[] = [
    {
      label: "Gemiddelde uptime",
      key: "uptime_avg",
      better: "up",
      fmt: (v) => (v < 0 ? "–" : `${v.toFixed(2).replace(".", ",")} %`),
    },
    { label: "Keren plat", key: "outages", better: "down" },
    {
      label: "Tijd plat",
      key: "down_seconds",
      better: "down",
      fmt: (v) => (v === 0 ? "0" : duration(v)),
    },
    { label: "Updates gelukt", key: "updates_ok", better: "up" },
    { label: "Updates mislukt", key: "updates_failed", better: "down" },
    { label: "Back-ups gemaakt", key: "backups_made", better: "up" },
    { label: "Controles mislukt", key: "verify_failed", better: "down" },
    { label: "Nieuwe bevindingen", key: "security_new", better: "down" },
    { label: "Opgeloste bevindingen", key: "security_resolved", better: "up" },
  ];
  return (
    <Card title="Vergeleken met de week ervoor">
      {!r.complete && (
        <p className="mb-2 text-xs text-slate-500">
          De week loopt nog: een halve week naast een volle, dus tellingen
          liggen vanzelf lager.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead className="border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className={thClass} />
              <th className={thClass}>Deze week</th>
              <th className={thClass}>Week ervoor</th>
              <th className={thClass}>Verschil</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const a = c.this[row.key];
              const b = c.previous[row.key];
              const fmt = row.fmt ?? String;
              const known = a >= 0 && b >= 0;
              const diff = a - b;
              const good = row.better === "up" ? diff > 0 : diff < 0;
              return (
                <tr key={row.key}>
                  <td className={tdClass}>{row.label}</td>
                  <td className={tdClass}>{fmt(a)}</td>
                  <td className={tdClass}>{fmt(b)}</td>
                  <td className={tdClass}>
                    {!known || Math.abs(diff) < 1e-9 ? (
                      <span className="text-slate-400">gelijk</span>
                    ) : (
                      <Badge tone={good ? "green" : "red"}>
                        {diff > 0 ? "+" : "−"}
                        {row.key === "uptime_avg"
                          ? `${Math.abs(diff).toFixed(2).replace(".", ",")} %-punt`
                          : row.key === "down_seconds"
                            ? duration(Math.abs(diff))
                            : Math.abs(diff)}
                      </Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// LoginBlocksWeekCard: blokkades van inloggen in de week (backlog 179).
function LoginBlocksWeekCard({
  b,
}: {
  b: NonNullable<WeekReport["login_blocks"]>;
}) {
  return (
    <Card title="Loginblokkades">
      <p className="text-sm">
        {b.total} {b.total === 1 ? "blokkade" : "blokkades"}: {b.by_user} op
        gebruikersnaam, {b.by_ip} op adres.
      </p>
      <table className="mt-2 w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Geblokkeerd</th>
            <th className="py-1 text-right font-medium">Keer</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {b.top.map((k) => (
            <tr key={k.kind + k.key}>
              <td className="py-1 pr-3">
                {k.kind === "ip" ? "adres " : "gebruiker "}
                <span className="font-mono text-xs">{k.key}</span>
              </td>
              <td className="py-1 text-right tabular-nums">{k.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-500">
        Een blokkade volgt op te veel mislukte pogingen. Veel blokkades van
        verschillende adressen wijzen op een aanval; Instellingen toont de
        lopende.
      </p>
    </Card>
  );
}

const zabbixSeverities: [string, string][] = [
  ["disaster", "Ramp"],
  ["high", "Hoog"],
  ["average", "Gemiddeld"],
  ["warning", "Waarschuwing"],
  ["info", "Info"],
  ["not_classified", "Niet ingedeeld"],
];

// ZabbixWeekCard: Zabbix-problemen op nodes van ClusterForge die in de week
// begonnen, per ernst, en de langste opgeloste (backlog 187).
function ZabbixWeekCard({ z }: { z: NonNullable<WeekReport["zabbix"]> }) {
  return (
    <Card title="Zabbix">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {zabbixSeverities
          .filter(([k]) => (z.started[k] ?? 0) > 0)
          .map(([k, label]) => (
            <Stat
              key={k}
              label={label}
              value={z.started[k]}
              tone={k === "disaster" || k === "high" ? "red" : undefined}
            />
          ))}
        <Stat label="Opgelost" value={z.resolved} />
      </div>
      {z.longest.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-medium text-slate-500">
            Duurde het langst
          </h3>
          <Lines items={z.longest} />
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Alleen problemen op nodes van ClusterForge, uit het logboek; elk
        probleem telt één keer, ook op meer nodes.
      </p>
    </Card>
  );
}

// LastTestsTable: per cluster de laatste back-upcontrole of failovertest
// (backlog 180 en 188); ouder dan vijf weken in oranje.
function LastTestsTable({ items, what }: { items: LastTest[]; what: string }) {
  return (
    <table className="mt-3 w-full text-left text-sm">
      <thead className="text-xs text-slate-500">
        <tr>
          <th className="py-1 pr-3 font-medium">Cluster</th>
          <th className="py-1 pr-3 font-medium">{what}</th>
          <th className="py-1 font-medium">Uitslag</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((c) => (
          <tr key={c.cluster_id}>
            <td className="py-1 pr-3">{c.name}</td>
            <td
              className={`py-1 pr-3 ${c.old ? "text-amber-700 dark:text-amber-300" : ""}`}
              title={c.old ? "Ouder dan vijf weken" : undefined}
            >
              {new Date(c.at).toLocaleDateString("nl-BE")}
              {c.old && " (oud)"}
            </td>
            <td className="py-1">
              <Badge
                tone={
                  c.result === "pass"
                    ? "green"
                    : c.result === "warning"
                      ? "amber"
                      : "red"
                }
              >
                {verifyWords[c.result]}
              </Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
