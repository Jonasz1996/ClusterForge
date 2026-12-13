"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { ActionDialog, ClusterStrip, JobBanner, OpnGate } from "@/components/opnsense/bits";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card, Input, PageHeader, Textarea } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { useMe } from "@/lib/auth";
import { netLines, useNetReqs, useNetReqsApply, useNetReqsIgnore, useNetSettingsSave, type NetItem, type NetSettings } from "@/lib/netreqs";
import { readNode, type OpnCluster } from "@/lib/opnsense";
import type { Job } from "@/lib/proxmox";

export default function OpnRequirementsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Firewall-vereisten per app"
        description="Elke rol van een cluster zegt in zijn template (network:) of in de extra vereisten op de clusterpagina wat hij op de firewall nodig heeft: uitgaande namen en poorten, LAN-toegang, port forwards op WAN en publiceren via NPM. Hier zie je wat er op deze firewall nog ontbreekt, als voorbeeld en als checklist. Niets gebeurt vanzelf: je kiest, tikt de naam van het cluster over en de wijziging gaat met herstelpunt, terugdraaitimer en proeven. ClusterForge maakt alleen pass-regels en raakt alleen wat van hem is (aliassen cfr_…, regels met cf-req:); anti-lockout, Proxmox, ClusterForge, SSH en de beschermde netten (standaard VLAN 90) nooit."
      />
      <Suspense>
        <OpnGate>{(c) => <Requirements key={c.key} c={c} />}</OpnGate>
      </Suspense>
    </div>
  );
}

type Result = { kind: "success"; job: Job } | { kind: "error"; message: string } | null;

const opBadge: Record<NetItem["op"], { text: string; tone: "green" | "blue" | "red" | "amber" | "slate" }> = {
  ok: { text: "staat er", tone: "green" },
  add: { text: "nieuw", tone: "blue" },
  set: { text: "bijwerken", tone: "amber" },
  del: { text: "weghalen", tone: "red" },
  skip: { text: "niet nodig / niet toegestaan", tone: "slate" },
  manual: { text: "zelf doen", tone: "amber" },
};

function Requirements({ c }: { c: OpnCluster }) {
  const node = readNode(c);
  const me = useMe();
  const admin = me.data?.user.role === "admin";
  const q = useNetReqs(node?.node_id);
  const apply = useNetReqsApply(node?.node_id ?? "");
  const ignore = useNetReqsIgnore();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [showOk, setShowOk] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const v = q.data;
  const items = v?.items ?? [];
  const chosen = items.filter((i) => picked.includes(i.key));
  const clusters = Array.from(new Set(items.map((i) => i.cluster || "Opruimen")));
  const selectable = (it: NetItem) => admin && (it.op === "add" || it.op === "set" || it.op === "del");
  const pendingKeys = items.filter((i) => (i.op === "add" || i.op === "set") && !i.ignored).map((i) => i.key);

  return (
    <div className="space-y-4">
      <ClusterStrip c={c} />
      <JobBanner result={result} />
      {q.isError && <Alert>{(q.error as Error).message}</Alert>}
      {v?.notes.map((n) => (
        <Alert key={n} kind="info">
          {n}
        </Alert>
      ))}
      {v && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {admin && (
            <>
              <Button disabled={picked.length === 0} onClick={() => setOpen(true)}>
                Gekozen toepassen ({picked.length})
              </Button>
              <Button variant="secondary" disabled={pendingKeys.length === 0} onClick={() => setPicked(pendingKeys)}>
                Alles wat ontbreekt kiezen ({pendingKeys.length})
              </Button>
            </>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(v.checklist);
              toast("Checklist gekopieerd (Markdown).");
            }}
          >
            Checklist kopiëren
          </Button>
          <label className="flex items-center gap-1 text-slate-500">
            <input type="checkbox" checked={showOk} onChange={(e) => setShowOk(e.target.checked)} /> ook wat al klopt
          </label>
          <span className="text-slate-500">Gecontroleerd {new Date(v.checked_at).toLocaleString("nl-BE")}</span>
        </div>
      )}
      {!v ? (
        <Card title="Vereisten">
          <p className="text-sm text-slate-500">{q.isLoading ? "Laden…" : "Kies een firewall."}</p>
        </Card>
      ) : items.length === 0 ? (
        <Card title="Vereisten">
          <p className="text-sm text-slate-500">Geen clusters met vereisten achter deze firewall.</p>
        </Card>
      ) : (
        clusters.map((cl) => {
          const list = items.filter((i) => (i.cluster || "Opruimen") === cl && (showOk || i.op !== "ok"));
          const open = v.per_cluster[cl] ?? 0;
          return (
            <Card key={cl} title={`${cl} · ${open ? `${open} open` : "in orde"}`}>
              {list.length === 0 ? (
                <p className="text-sm text-slate-500">Alles staat er.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  {list.map((it) => (
                    <li key={it.key} className={`flex items-start gap-3 py-2 ${it.ignored ? "opacity-50" : ""}`}>
                      {selectable(it) ? (
                        <input
                          type="checkbox"
                          className="mt-1"
                          aria-label={`Kies ${it.title}`}
                          checked={picked.includes(it.key)}
                          onChange={(e) => setPicked((p) => (e.target.checked ? [...p, it.key] : p.filter((k) => k !== it.key)))}
                        />
                      ) : (
                        <span className="w-[13px]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div>
                          <Badge tone={opBadge[it.op].tone}>{opBadge[it.op].text}</Badge>{" "}
                          <span className="text-xs text-slate-500">{it.kind === "dnat" ? "port forward" : it.kind === "alias" ? "alias" : "regel"}</span>{" "}
                          {it.role ? <span className="text-xs text-slate-500">· {it.role} · </span> : null}
                          {it.title}
                        </div>
                        {it.detail && <div className="mt-0.5 font-mono text-xs break-all text-slate-500">{it.detail}</div>}
                        {it.op !== "ok" && <div className="mt-0.5 text-xs text-slate-500">{it.check}</div>}
                      </div>
                      {admin && it.op !== "ok" && (
                        <button
                          type="button"
                          className="text-xs whitespace-nowrap text-slate-500 underline"
                          onClick={() => ignore.mutate({ key: it.key, ignore: !it.ignored })}
                        >
                          {it.ignored ? "niet meer negeren" : "negeren (al geregeld)"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })
      )}
      {v && v.apps.length > 0 && (
        <Card title="Wat elke app vraagt">
          <ul className="space-y-2 text-sm">
            {v.apps.map((a) => (
              <li key={a.id}>
                <Link className="font-medium underline" href={`/clusters/detail?id=${a.id}`}>
                  {a.name}
                </Link>{" "}
                <span className="text-xs text-slate-500">{a.template || "zonder template"}</span>
                {a.error && <div className="text-xs text-red-600">{a.error}</div>}
                {a.roles.map((r) => {
                  const lines = netLines(r.network);
                  return (
                    <div key={r.name} className="ml-3 text-xs text-slate-600 dark:text-slate-300">
                      <b>{r.name}</b> ({r.hosts.map((h) => h.ip).join(", ") || "geen nodes"}){r.source ? ` · uit ${r.source}` : ""}:{" "}
                      {lines.length ? lines.join(" · ") : "alleen de basis"}
                    </div>
                  );
                })}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {v && <SettingsCard s={v.settings} admin={admin} />}
      {v && (
        <Card title="Checklist (Markdown)">
          <pre className="max-h-96 overflow-auto text-xs whitespace-pre-wrap">{v.checklist}</pre>
        </Card>
      )}
      {open && v && (
        <ActionDialog
          title="Firewall-vereisten toepassen"
          confirm={v.confirm}
          prod={c.environment === "prod"}
          label="Toepassen"
          start={(b) => apply.mutateAsync({ keys: picked, ...b })}
          onClose={() => setOpen(false)}
          onDone={(j) => {
            setOpen(false);
            setPicked([]);
            setResult({ kind: "success", job: j });
          }}
        >
          <p>
            Dit gaat als één wijziging naar {v.firewall}, met herstelpunt, terugdraaitimer en proeven. Aliassen die een gekozen regel nodig heeft, gaan
            vanzelf mee.
          </p>
          <ul className="list-disc pl-5">
            {chosen.map((i) => (
              <li key={i.key}>
                {i.cluster ? `${i.cluster}: ` : ""}
                {i.check}
              </li>
            ))}
          </ul>
        </ActionDialog>
      )}
    </div>
  );
}

function SettingsCard({ s, admin }: { s: NetSettings; admin: boolean }) {
  const save = useNetSettingsSave();
  const [lan, setLan] = useState(s.lan_source);
  const [prot, setProt] = useState(s.protected.join("\n"));
  const [nofw, setNofw] = useState(s.no_forward.join(", "));
  const [baseOn, setBaseOn] = useState(s.base_on);
  const [baseFrom, setBaseFrom] = useState(s.base_from ?? "");
  const [fqdn, setFqdn] = useState((s.base.egress_fqdn ?? []).join("\n"));
  const [nets, setNets] = useState((s.base.egress_nets ?? []).join("\n"));
  const [notify, setNotify] = useState(s.notify);
  const [cfOn, setCfOn] = useState(s.extern_cloudflare ?? true);
  const [cfAlias, setCfAlias] = useState(s.cloudflare_alias || "Cloudflare_IPs");
  const lines = (t: string) =>
    t
      .split(/[\s,]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <Card title="Instellingen">
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-slate-500">LAN-bron (alias of net) voor LAN-toegang zonder from</span>
          <Input value={lan} disabled={!admin} onChange={(e) => setLan(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Nooit doorsturen van WAN (poorten)</span>
          <Input value={nofw} disabled={!admin} onChange={(e) => setNofw(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Beschermde netten (nooit regels op die interface, nooit een forward erheen)</span>
          <Textarea rows={3} value={prot} disabled={!admin} onChange={(e) => setProt(e.target.value)} />
        </label>
        <div className="space-y-1">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={baseOn} disabled={!admin} onChange={(e) => setBaseOn(e.target.checked)} /> Basis voor elke rol (zoals
            CT_basis_extern: CrowdSec, ClamAV, GitHub, registries, pypi, npm)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={notify} disabled={!admin} onChange={(e) => setNotify(e.target.checked)} /> Ontbrekende vereisten in
            Aandacht nodig
          </label>
        </div>
        <label className="space-y-1 md:col-span-2">
          <span className="text-slate-500">
            Basis overnemen uit alias (bij elke controle: adressen, netten en namen van die alias, zoals de roterende IP&apos;s van Docker Hub en CrowdSec; leeg = niets overnemen)
          </span>
          <Input value={baseFrom} disabled={!admin} onChange={(e) => setBaseFrom(e.target.value)} />
        </label>
        <div className="space-y-1 md:col-span-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={cfOn} disabled={!admin} onChange={(e) => setCfOn(e.target.checked)} /> Extern publiceren: WAN 80/443
            naar NPM alleen vanaf Cloudflare (ClusterForge controleert de regel; apps gaan alleen online via een proxied naam, oranje wolk)
          </label>
          <label className="block space-y-1">
            <span className="text-slate-500">Alias met de adressen van Cloudflare (URL-tabel cloudflare.com/ips-v4 + ips-v6, dagelijks)</span>
            <Input value={cfAlias} disabled={!admin || !cfOn} onChange={(e) => setCfAlias(e.target.value)} />
          </label>
        </div>
        <label className="space-y-1">
          <span className="text-slate-500">Basis: namen (TCP 80/443)</span>
          <Textarea rows={6} value={fqdn} disabled={!admin} onChange={(e) => setFqdn(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Basis: vaste reeksen (roterende IP&apos;s die een FQDN-alias mist)</span>
          <Textarea rows={6} value={nets} disabled={!admin} onChange={(e) => setNets(e.target.value)} />
        </label>
      </div>
      {admin && (
        <div className="mt-3">
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                {
                  ...s,
                  lan_source: lan.trim(),
                  protected: lines(prot),
                  no_forward: lines(nofw).map(Number),
                  base_on: baseOn,
                  base_from: baseFrom.trim(),
                  extern_cloudflare: cfOn,
                  cloudflare_alias: cfAlias.trim(),
                  notify,
                  base: { ...s.base, egress_fqdn: lines(fqdn), egress_nets: lines(nets) },
                },
                {
                  onSuccess: () => toast("Bewaard."),
                  onError: (e) => toast(e instanceof ApiError ? e.message : "Bewaren mislukte.", "error"),
                },
              )
            }
          >
            Bewaren
          </Button>
        </div>
      )}
    </Card>
  );
}
