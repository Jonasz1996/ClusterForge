"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  Empty,
  QueryState,
  tableClass,
  tdClass,
  thClass,
} from "@/components/inventory/bits";
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Label,
  PageHeader,
  Select,
} from "@/components/ui";
import type { components } from "@/lib/api/schema";
import { useIsAdmin } from "@/lib/inventory";
import { call } from "@/lib/replace";

// Centrale meldingen (plugin centrale-meldingen, plan Jonas 8/12): elke
// inframelding naar het ntfy-kanaal van de app, als probleem met een vaste
// ID en Opgelost, de vaste prioriteitentabel, het mailvangnet, ntfy zelf
// bewaken en Zabbix zonder overlap. Volgt internal/meldcentrum.

type Status = components["schemas"]["NotifyCentralStatus"];
type Settings = components["schemas"]["NotifyCentralSettings"];
type Problem = components["schemas"]["NotifyCentralProblem"];

const key = ["notify-central"] as const;

const timeFmt = new Intl.DateTimeFormat("nl-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function prioTone(p: number): "red" | "amber" | "blue" | "slate" {
  if (p >= 5) return "red";
  if (p >= 4) return "amber";
  if (p >= 3) return "blue";
  return "slate";
}

function topicText(t: string, fallback: string) {
  return t || fallback || "clusterforge (kanaal zelf)";
}

function ProblemRow({
  p,
  isAdmin,
  onMsg,
  channelTopic,
}: {
  p: Problem;
  isAdmin: boolean;
  onMsg: (m: string) => void;
  channelTopic: string;
}) {
  const qc = useQueryClient();
  const close = useMutation({
    mutationFn: () =>
      call("POST", `/notify-central/problems/${p.id}/resolve`),
    onSuccess: () => {
      onMsg(`${p.id} gesloten; Opgelost is verstuurd met dezelfde ID.`);
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => onMsg(String(e)),
  });
  return (
    <tr>
      <td className={tdClass}>
        <Badge tone={prioTone(p.priority)}>{p.priority}</Badge>
      </td>
      <td className={tdClass}>
        {p.title}
        <span className="block text-xs text-slate-500">
          <code>{p.id}</code> · kanaal {topicText(p.topic, channelTopic)}
          {p.count > 1 && ` · ${p.count} keer`}
          {p.mailed_at && " · ook gemaild"}
        </span>
      </td>
      <td className={tdClass + " whitespace-nowrap"}>
        {timeFmt.format(new Date(p.opened_at))}
        {p.resolved_at && (
          <span className="block text-xs text-slate-500">
            opgelost {timeFmt.format(new Date(p.resolved_at))}
          </span>
        )}
      </td>
      {isAdmin && (
        <td className={tdClass}>
          {!p.resolved_at && (
            <Button
              variant="ghost"
              disabled={close.isPending}
              onClick={() => close.mutate()}
            >
              Sluiten
            </Button>
          )}
        </td>
      )}
    </tr>
  );
}

export default function CentralNotifyPage() {
  const isAdmin = useIsAdmin();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [draft, setForm] = useState<Settings | null>(null);
  const [testCluster, setTestCluster] = useState("");
  const q = useQuery({
    queryKey: key,
    queryFn: () => call<Status>("GET", "/notify-central"),
    refetchInterval: 30_000,
  });
  const v = q.data;
  // Wat je aanpast; zonder aanpassing de bewaarde instellingen.
  const form = draft ?? v?.settings ?? null;
  const save = useMutation({
    mutationFn: (s: Settings) => call<Status>("PUT", "/notify-central", s),
    onSuccess: (r) => {
      qc.setQueryData(key, r);
      setForm(r.settings);
      setMsg("Bewaard.");
    },
    onError: (e) => setMsg(String(e)),
  });
  const testMail = useMutation({
    mutationFn: () => call("POST", "/notify-central/test-mail"),
    onSuccess: () => setMsg("Testmail verstuurd via de relay."),
    onError: (e) => setMsg(String(e)),
  });
  const testProblem = useMutation({
    mutationFn: () =>
      call<{ id: string }>(
        "POST",
        "/notify-central/test-problem",
        testCluster ? { cluster_id: testCluster } : {},
      ),
    onSuccess: (r) => {
      setMsg(
        `Testprobleem ${r.id} verstuurd. Sluit het hieronder: Opgelost vervangt de melding op je gsm.`,
      );
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => setMsg(String(e)),
  });
  const set = (patch: Partial<Settings>) =>
    form && setForm({ ...form, ...patch });
  const channelTopic = v?.ntfy.topic ?? "clusterforge";
  const topics = v
    ? Array.from(
        new Set(
          [
            ...v.routes.map((r) => topicText(r.topic, channelTopic)),
            topicText(v.settings.fallback, channelTopic),
          ].map((t) => t.replace(" (kanaal zelf)", "")),
        ),
      ).sort()
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centrale meldingen"
        description="ClusterForge meldt alle infra (dienst plat, schijf, back-ups, certificaten, updates, databasereplica's) op het ntfy-kanaal van de app waar het over gaat: media plat komt op het kanaal media. Apps melden alleen hun eigen functionele zaken. Elk probleem heeft een vaste ID; komt het terug terwijl het open staat, dan telt ClusterForge het zonder nieuwe melding, en Opgelost vervangt de melding op de gsm."
      />
      {msg && <Alert kind="info">{msg}</Alert>}
      <QueryState q={q}>
        {v && form && (
          <>
            <Card title="ntfy en vangnet">
              {!v.ntfy.found ? (
                <Alert>
                  Geen Postfix-relay met ntfy aan. Zet ntfy aan op de relay en
                  kies daar &quot;Meldingen hierheen sturen&quot;.
                  {v.ntfy.error && ` (${v.ntfy.error})`}
                </Alert>
              ) : (
                <ul className="space-y-1 text-sm">
                  <li>
                    ntfy op{" "}
                    <Link
                      href={`/clusters/detail?id=${v.ntfy.cluster}`}
                      className="hover:underline"
                    >
                      {v.ntfy.name}
                    </Link>{" "}
                    ({v.ntfy.url}):{" "}
                    {v.ntfy.healthy == null ? (
                      <span className="text-slate-500">nog niet gecontroleerd</span>
                    ) : v.ntfy.healthy ? (
                      <Badge tone="green">gezond</Badge>
                    ) : (
                      <Badge tone="red">
                        antwoordt niet ({v.ntfy.fails}×)
                      </Badge>
                    )}
                    {v.ntfy.error && (
                      <span className="block text-xs text-red-700 dark:text-red-300">
                        {v.ntfy.error}
                      </span>
                    )}
                  </li>
                  <li>
                    Mail via de relay naar{" "}
                    {v.mail.to.length ? (
                      v.mail.to.join(", ")
                    ) : (
                      <Badge tone="amber">geen ontvanger</Badge>
                    )}{" "}
                    van {v.mail.sender || "?"}
                    {v.mail.last_at && (
                      <span className="block text-xs text-slate-500">
                        laatste mail {timeFmt.format(new Date(v.mail.last_at))}
                        {v.mail.error ? `: ${v.mail.error}` : ": gelukt"}
                      </span>
                    )}
                  </li>
                  <li className="text-slate-600 dark:text-slate-400">
                    Abonneer in de ntfy-app (of in media) op deze kanalen:{" "}
                    {topics.map((t) => (
                      <code key={t} className="mr-2">
                        {t}
                      </code>
                    ))}
                  </li>
                </ul>
              )}
            </Card>

            <Card title="Instellingen">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="mc-fallback">
                    Kanaal voor wat bij geen app hoort
                  </Label>
                  <Input
                    id="mc-fallback"
                    placeholder={channelTopic}
                    value={form.fallback}
                    disabled={!isAdmin}
                    onChange={(e) => set({ fallback: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Proxmox-hosts, databaseclusters, OPNsense, Zabbix-hosts
                    zonder node. Leeg: het kanaal van ClusterForge zelf.
                  </p>
                </div>
                <div>
                  <Label htmlFor="mc-app">Kanaal van de meldingen-app</Label>
                  <Input
                    id="mc-app"
                    value={form.mail_app}
                    disabled={!isAdmin}
                    onChange={(e) => set({ mail_app: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Ligt deze app plat (prioriteit 5), dan zie je ntfy daar niet:
                    dan gaat het ook via mail.
                  </p>
                </div>
                <div>
                  <Label htmlFor="mc-mail">Mail van het vangnet naar</Label>
                  <Input
                    id="mc-mail"
                    placeholder={v.mail.to.join(", ") || "jij@voorbeeld.be"}
                    value={form.mail_to}
                    disabled={!isAdmin}
                    onChange={(e) => set({ mail_to: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Leeg: de ontvanger van de testmail van de relay.
                  </p>
                </div>
                <div>
                  <Label htmlFor="mc-zbx">Zabbix doorsturen vanaf</Label>
                  <Select
                    id="mc-zbx"
                    value={form.zabbix ? String(form.zabbix_from) : "0"}
                    disabled={!isAdmin}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      set(
                        n === 0
                          ? { zabbix: false }
                          : { zabbix: true, zabbix_from: n },
                      );
                    }}
                  >
                    <option value="0">niet (Zabbix stuurt niets door)</option>
                    <option value="2">waarschuwing</option>
                    <option value="3">gemiddeld</option>
                    <option value="4">hoog</option>
                    <option value="5">ramp</option>
                  </Select>
                  <p className="mt-1 text-xs text-slate-500">
                    Alleen wat ClusterForge zelf niet ziet.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.mail_critical}
                    disabled={!isAdmin}
                    onChange={(e) => set({ mail_critical: e.target.checked })}
                  />
                  Elke prioriteit 5 ook via mail
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.watch_ntfy}
                    disabled={!isAdmin}
                    onChange={(e) => set({ watch_ntfy: e.target.checked })}
                  />
                  ntfy elke minuut controleren
                </label>
              </div>
              {isAdmin && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    disabled={save.isPending}
                    onClick={() => save.mutate(form)}
                  >
                    Bewaren
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={testMail.isPending}
                    onClick={() => testMail.mutate()}
                  >
                    Testmail sturen
                  </Button>
                  <Select
                    aria-label="Cluster voor het testprobleem"
                    value={testCluster}
                    onChange={(e) => setTestCluster(e.target.value)}
                    className="w-auto"
                  >
                    <option value="">kanaal voor de rest</option>
                    {v.routes.map((r) => (
                      <option key={r.cluster_id} value={r.cluster_id}>
                        {r.name} → {topicText(r.topic, channelTopic)}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="secondary"
                    disabled={testProblem.isPending}
                    onClick={() => testProblem.mutate()}
                  >
                    Testprobleem sturen
                  </Button>
                </div>
              )}
            </Card>

            <Card title={`Open problemen (${v.open.length})`}>
              {v.open.length === 0 ? (
                <Empty>Geen brandjes.</Empty>
              ) : (
                <div className="relative -mx-4 overflow-x-auto sm:mx-0">
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th className={thClass}>Prio</th>
                        <th className={thClass}>Probleem</th>
                        <th className={thClass}>Sinds</th>
                        {isAdmin && <th className={thClass} />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {v.open.map((p) => (
                        <ProblemRow
                          key={p.id}
                          p={p}
                          isAdmin={isAdmin}
                          onMsg={setMsg}
                          channelTopic={channelTopic}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {v.recent.length > 0 && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm">
                    Opgelost in de laatste 24 uur ({v.recent.length})
                  </summary>
                  <table className={tableClass + " mt-2"}>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {v.recent.map((p) => (
                        <ProblemRow
                          key={p.id}
                          p={p}
                          isAdmin={false}
                          onMsg={setMsg}
                          channelTopic={channelTopic}
                        />
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
            </Card>

            <Card title="Kanaal per cluster">
              <div className="relative -mx-4 overflow-x-auto sm:mx-0">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th className={thClass}>Cluster</th>
                      <th className={thClass}>App</th>
                      <th className={thClass}>Kanaal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {v.routes.map((r) => (
                      <tr key={r.cluster_id}>
                        <td className={tdClass}>
                          <Link
                            href={`/clusters/detail?id=${r.cluster_id}`}
                            className="hover:underline"
                          >
                            {r.name}
                          </Link>
                          <span className="block text-xs text-slate-500">
                            {r.template || "eigen cluster"}
                          </span>
                        </td>
                        <td className={tdClass}>{r.app || "-"}</td>
                        <td className={tdClass}>
                          <Input
                            aria-label={`Kanaal voor ${r.name}`}
                            className="w-48"
                            disabled={!isAdmin}
                            placeholder={r.app || form.fallback || channelTopic}
                            value={form.topics[r.cluster_id] ?? ""}
                            onChange={(e) =>
                              set({
                                topics: {
                                  ...form.topics,
                                  [r.cluster_id]: e.target.value,
                                },
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Leeg volgt de app van de template, anders het kanaal voor de
                rest. Vergeet niet te bewaren.
              </p>
            </Card>

            <Card title="Prioriteiten (voor alle apps)">
              <ul className="space-y-2 text-sm">
                {v.table.map((l) => (
                  <li key={l.priority}>
                    <Badge tone={prioTone(l.priority)}>{l.priority}</Badge>{" "}
                    <strong>{l.meaning}</strong>
                    <span className="block text-xs text-slate-500">
                      {l.examples.join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">
                Alleen 5 komt tijdens de stille uren door. Een app stuurt een
                probleem met een eigen vaste ID in X-Sequence-ID en sluit het
                met hetzelfde ID (prioriteit 2, tag white_check_mark).
              </p>
            </Card>

            <Card title="Zabbix">
              <p className="text-sm">
                Zabbix blijft de meetmotor voor wat ClusterForge niet ziet
                (switches, UPS, hosts zonder agent, CPU, geheugen, netwerk).
                ClusterForge stuurt die problemen door; wat het zelf al meldt
                (node of agent weg, schijf, diensten, databases, certificaten)
                niet.
              </p>
              {!v.settings.zabbix ? (
                <p className="mt-2 text-sm text-slate-500">Staat uit.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">
                  <li>
                    {v.zabbix.forwarded} open probleem(en) doorgestuurd,{" "}
                    {v.zabbix.covered} niet omdat ClusterForge ze zelf meldt,{" "}
                    {v.zabbix.below} onder de drempel.
                    {v.zabbix.covered_samples.length > 0 && (
                      <span className="block text-xs text-slate-500">
                        Zelf gemeld: {v.zabbix.covered_samples.join(" · ")}
                      </span>
                    )}
                    {v.zabbix.error && (
                      <span className="block text-xs text-amber-700 dark:text-amber-300">
                        {v.zabbix.error}
                      </span>
                    )}
                  </li>
                  {v.zabbix_actions.length > 0 && (
                    <li>
                      <Alert kind="info">
                        Zabbix stuurt zelf ook berichten met:{" "}
                        {v.zabbix_actions.join(", ")}. Zet die acties uit in
                        Zabbix (anders dubbel), behalve één actie voor de
                        template ClusterForge: die meldt als ClusterForge zelf
                        plat ligt.
                      </Alert>
                    </li>
                  )}
                  {v.zabbix_actions_error && (
                    <li className="text-xs text-slate-500">
                      Acties van Zabbix niet te lezen: {v.zabbix_actions_error}
                    </li>
                  )}
                </ul>
              )}
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}
