"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ago } from "@/components/inventory/bits";
import { Modal } from "@/components/Modal";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { useTemplates } from "@/lib/deploy";
import { useClusters, useIsAdmin } from "@/lib/inventory";
import {
  emptyPack,
  nodeState,
  toInput,
  useApplyZabbixTemplate,
  useDeleteZabbixTemplate,
  useSaveZabbixTemplate,
  useZabbixTemplates,
  type ZabbixTemplateEntry,
  type ZabbixTemplateFile,
  type ZabbixTemplateInput,
} from "@/lib/zabbixTemplates";

function errText(e: unknown) {
  return e instanceof ApiError ? e.message : "Er ging iets mis.";
}

const targetLabel: Record<string, string> = {
  scripts: "Nodes: /etc/zabbix/scripts/<pakket>/",
  externalscripts: "Zabbix-server: externalscripts",
  alertscripts: "Zabbix-server: alertscripts",
};

export default function ZabbixTemplatesPage() {
  const q = useZabbixTemplates();
  const isAdmin = useIsAdmin();
  const [edit, setEdit] = useState<{ packKey: string; pack: ZabbixTemplateInput; builtin: boolean; isNew: boolean } | null>(null);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Zabbix-templates"
        description="Een pakket is een Zabbix-template met wat de nodes ervoor nodig hebben: UserParameters, eigen scripts en een collector. ClusterForge importeert de template via de Zabbix-API, zet de bestanden met de agent op de nodes die erbij horen, herstart zabbix-agent2 en koppelt de template aan hun host. Elke minuut, en meteen na bewaren."
        actions={
          isAdmin && (
            <Button onClick={() => setEdit({ packKey: "", pack: { ...emptyPack }, builtin: false, isNew: true })}>Nieuw pakket</Button>
          )
        }
      />
      {q.isError && <Alert>{errText(q.error)}</Alert>}
      {q.data && !q.data.ready && (
        <Alert kind="info">
          Vul eerst het adres en het API-token van Zabbix in bij{" "}
          <Link href="/zabbix" className="font-medium underline">
            Zabbix → Agents
          </Link>
          . Een pakket komt alleen op nodes met een Zabbix-agent.
        </Alert>
      )}
      {q.data && !q.data.auto_prod && (
        <Alert kind="info">
          Productienodes krijgen een pakket automatisch alleen als &quot;Ook productie&quot; aan staat bij Zabbix → Agents. Met &quot;Nu toepassen&quot; kan het altijd.
        </Alert>
      )}
      {q.data?.packs.map((p) => (
        <PackCard
          key={p.key}
          p={p}
          isAdmin={isAdmin}
          onEdit={() => setEdit({ packKey: p.key, pack: toInput(p), builtin: p.builtin, isNew: false })}
        />
      ))}
      {edit && <EditDialog {...edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function PackCard({ p, isAdmin, onEdit }: { p: ZabbixTemplateEntry; isAdmin: boolean; onEdit: () => void }) {
  const apply = useApplyZabbixTemplate();
  const save = useSaveZabbixTemplate();
  const del = useDeleteZabbixTemplate();
  const ok = p.nodes.filter((n) => n.wanted && !n.pending).length;
  const want = p.nodes.filter((n) => n.wanted).length;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          {p.name}
          <span className="font-mono text-xs text-slate-500">{p.key}</span>
          {p.builtin && <Badge tone="blue">ingebouwd</Badge>}
          {!p.enabled ? <Badge>uit</Badge> : p.import_error ? <Badge tone="red">import mislukt</Badge> : p.imported ? <Badge tone="green">in Zabbix</Badge> : <Badge tone="amber">nog te importeren</Badge>}
        </span>
      }
      summary={<p className="text-sm text-slate-500">{p.enabled ? `${ok} van ${want} nodes in orde` : "uit"}</p>}
    >
      <div className="space-y-3 text-sm">
        {p.description && <p className="text-slate-600 dark:text-slate-400">{p.description}</p>}
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
          <dt className="text-slate-500">Templates</dt>
          <dd>
            {p.templates.length === 0
              ? "geen (alleen scripts)"
              : p.templates.map((t) => (p.cluster_templates.includes(t) ? `${t} (hulphost per cluster)` : t)).join(", ")}
          </dd>
          <dt className="text-slate-500">Op</dt>
          <dd>
            {p.match_all
              ? "alle nodes met een Zabbix-agent"
              : [p.match_templates.length > 0 && `clusters van template ${p.match_templates.join(", ")}`, p.match_clusters.length > 0 && `${p.match_clusters.length} gekozen cluster(s)`]
                  .filter(Boolean)
                  .join(" en ") || "nog niets gekozen"}
          </dd>
          <dt className="text-slate-500">Bestanden</dt>
          <dd>
            {p.files.length === 0
              ? "geen"
              : p.files.map((f) => `${f.name} (${f.target})`).join(", ")}
            {p.collector && <span className="text-slate-500"> · collector {p.collector} elke {p.collect_every} s</span>}
          </dd>
          {p.imported_at && (
            <>
              <dt className="text-slate-500">Geïmporteerd</dt>
              <dd>{ago(p.imported_at)}</dd>
            </>
          )}
        </dl>
        {p.import_error && <Alert>{p.import_error}</Alert>}
        {p.nodes.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {p.nodes.map((n) => {
              const st = nodeState(n);
              return (
                <li key={n.node_id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <Link href={`/nodes/detail?id=${n.node_id}`} className="font-medium hover:underline">
                    {n.hostname}
                  </Link>
                  {n.cluster_name && <span className="text-xs text-slate-500">{n.cluster_name}</span>}
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {!n.agent && n.server_files.length > 0 && <span className="text-xs text-slate-500">alleen serverscripts</span>}
                  {n.applied_at && <span className="text-xs text-slate-500">{ago(n.applied_at)}</span>}
                  {n.job_id && (
                    <Link href={`/jobs/detail?id=${n.job_id}`} className="text-xs text-brand-700 hover:underline dark:text-sky-300">
                      taak
                    </Link>
                  )}
                  {n.error && n.pending && <span className="w-full text-xs break-words text-red-600 dark:text-red-400">{n.error}</span>}
                </li>
              );
            })}
          </ul>
        )}
        {p.hosts.length > 0 && (
          <p className="text-xs text-slate-500">
            Hulphosts:{" "}
            {p.hosts.map((h) => (
              <span key={h.cluster_id} className={h.error ? "text-red-600 dark:text-red-400" : undefined} title={h.error || undefined}>
                {h.host}
                {h.error ? " (fout)" : ""}{" "}
              </span>
            ))}
          </p>
        )}
        {apply.data && !apply.data.ok && <Alert>{apply.data.error}</Alert>}
        {(apply.isError || save.isError || del.isError) && <Alert>{errText(apply.error ?? save.error ?? del.error)}</Alert>}
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onEdit}>
              {p.builtin ? "Instellen" : "Bewerken"}
            </Button>
            <Button
              variant="secondary"
              disabled={save.isPending}
              onClick={() => save.mutate({ key: p.key, body: { ...toInput(p), enabled: !p.enabled } })}
            >
              {p.enabled ? "Uitzetten" : "Aanzetten"}
            </Button>
            {p.enabled && (
              <Button
                disabled={apply.isPending}
                onClick={() => apply.mutate(p.key, { onSuccess: (r) => r.ok && toast("Template geïmporteerd; de nodes krijgen het pakket nu.") })}
              >
                Nu toepassen
              </Button>
            )}
            {!p.builtin && (
              <Button
                variant="secondary"
                disabled={del.isPending}
                onClick={() => {
                  if (window.confirm(`Pakket ${p.name} verwijderen? Het gaat eerst van de nodes en de template wordt ontkoppeld.`)) del.mutate(p.key);
                }}
              >
                Verwijderen
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

async function readFile(f: File): Promise<string> {
  return await f.text();
}

function EditDialog({
  packKey: initialKey,
  pack,
  builtin,
  isNew,
  onClose,
}: {
  packKey: string;
  pack: ZabbixTemplateInput;
  builtin: boolean;
  isNew: boolean;
  onClose: () => void;
}) {
  const save = useSaveZabbixTemplate();
  const templates = useTemplates();
  const clusters = useClusters();
  const [key, setKey] = useState(initialKey);
  const [f, setF] = useState<ZabbixTemplateInput>(pack);
  const set = <K extends keyof ZabbixTemplateInput>(k: K, v: ZabbixTemplateInput[K]) => setF({ ...f, [k]: v });
  const yamlTemplates = useMemo(() => [...f.template_yaml.matchAll(/^\s*-?\s*template:\s*['"]?([^'"\n]+?)['"]?\s*$/gm)].map((m) => m[1]), [f.template_yaml]);
  const setFile = (i: number, v: Partial<ZabbixTemplateFile>) => set("files", f.files.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const submit = () =>
    save.mutate(
      { key: key.trim(), body: f },
      {
        onSuccess: () => {
          toast("Bewaard; ClusterForge importeert de template en zet het pakket op de nodes.");
          onClose();
        },
      },
    );
  return (
    <Modal title={builtin ? `${f.name} instellen` : isNew ? "Nieuw pakket" : `${f.name} bewerken`} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        {builtin ? (
          <p className="text-slate-600 dark:text-slate-400">
            Een ingebouwd pakket komt met ClusterForge mee. Je kiest hier alleen of het aan staat en de extra variabelen (zoals CERT_HOST=clusterforge.jbogaert.be voor de certificaatcontrole).
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Sleutel" htmlFor="zt-key" hint="Kleine letters, cijfers en -. Wordt de map /etc/zabbix/scripts/<sleutel>/.">
                <Input id="zt-key" value={key} disabled={!isNew} onChange={(e) => setKey(e.target.value)} placeholder="mijn-app" />
              </Field>
              <Field label="Naam" htmlFor="zt-name">
                <Input id="zt-name" value={f.name} onChange={(e) => set("name", e.target.value)} />
              </Field>
            </div>
            <Field label="Omschrijving" htmlFor="zt-desc">
              <Input id="zt-desc" value={f.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
            <Field label="Template (export uit Zabbix, yaml)" htmlFor="zt-yaml" hint="Leeg laten kan: dan zet het pakket alleen scripts en UserParameters.">
              <input
                type="file"
                accept=".yaml,.yml"
                className="mb-2 block text-xs"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) set("template_yaml", await readFile(file));
                }}
              />
              <Textarea id="zt-yaml" rows={6} className="font-mono text-xs" value={f.template_yaml} onChange={(e) => set("template_yaml", e.target.value)} />
            </Field>
            {yamlTemplates.length > 0 && (
              <fieldset>
                <legend className="mb-1 font-medium">Templates voor een hulphost per cluster</legend>
                <p className="mb-1 text-xs text-slate-500">Aangevinkt: niet op de nodes, maar op een host &lt;cluster&gt;-cluster zonder agent, met de VIP&apos;s als macro&apos;s {"{$CF.PARAM.VIP}"}.</p>
                {yamlTemplates.map((t) => (
                  <label key={t} className="mr-4 inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={f.cluster_templates.includes(t)} onChange={() => set("cluster_templates", toggle(f.cluster_templates, t))} />
                    {t}
                  </label>
                ))}
              </fieldset>
            )}
            <Field label="UserParameters" htmlFor="zt-up" hint="Regels UserParameter=sleutel,commando. Scripts staan in /etc/zabbix/scripts/<sleutel>/.">
              <Textarea id="zt-up" rows={4} className="font-mono text-xs" value={f.userparams} onChange={(e) => set("userparams", e.target.value)} placeholder="UserParameter=mijnapp.status,/etc/zabbix/scripts/mijn-app/status.sh" />
            </Field>
            <fieldset className="space-y-2">
              <legend className="font-medium">Scripts en bestanden</legend>
              {f.files.map((file, i) => (
                <div key={i} className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800">
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <Input aria-label="Bestandsnaam" value={file.name} onChange={(e) => setFile(i, { name: e.target.value })} placeholder="status.sh" />
                    <Select aria-label="Doel" value={file.target} onChange={(e) => setFile(i, { target: e.target.value as ZabbixTemplateFile["target"] })}>
                      {Object.entries(targetLabel).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </Select>
                    <Button variant="secondary" onClick={() => set("files", f.files.filter((_, j) => j !== i))}>
                      Weg
                    </Button>
                  </div>
                  <input
                    type="file"
                    className="block text-xs"
                    onChange={async (e) => {
                      const up = e.target.files?.[0];
                      if (up) setFile(i, { content: await readFile(up), name: file.name || up.name });
                    }}
                  />
                  <Textarea aria-label="Inhoud" rows={5} className="font-mono text-xs" value={file.content} onChange={(e) => setFile(i, { content: e.target.value })} />
                </div>
              ))}
              <Button variant="secondary" onClick={() => set("files", [...f.files, { name: "", target: "scripts", content: "" }])}>
                Script toevoegen
              </Button>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Collector" htmlFor="zt-coll" hint="Een script dat als root op een timer draait (bv. een statusbestand voor de UserParameter).">
                <Select id="zt-coll" value={f.collector} onChange={(e) => set("collector", e.target.value)}>
                  <option value="">Geen</option>
                  {f.files
                    .filter((x) => x.target === "scripts" && x.name)
                    .map((x) => (
                      <option key={x.name} value={x.name}>
                        {x.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Elke (seconden)" htmlFor="zt-every">
                <Input id="zt-every" type="number" min={10} max={3600} value={f.collect_every} onChange={(e) => set("collect_every", Number(e.target.value))} />
              </Field>
            </div>
            <fieldset>
              <legend className="mb-1 font-medium">Op welke nodes</legend>
              <label className="mb-2 flex items-center gap-1.5">
                <input type="checkbox" checked={f.match_all} onChange={(e) => set("match_all", e.target.checked)} />
                Alle nodes met een Zabbix-agent
              </label>
              {!f.match_all && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-xs text-slate-500">Clusters van deze templates</p>
                    {(templates.data ?? []).map((t) => (
                      <label key={t.name} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={f.match_templates.includes(t.name)} onChange={() => set("match_templates", toggle(f.match_templates, t.name))} />
                        {t.title} <span className="font-mono text-xs text-slate-500">{t.name}</span>
                      </label>
                    ))}
                  </div>
                  <div>
                    <p className="mb-1 text-xs text-slate-500">Of deze clusters</p>
                    {(clusters.data ?? []).map((c) => (
                      <label key={c.id} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={f.match_clusters.includes(c.id)} onChange={() => set("match_clusters", toggle(f.match_clusters, c.id))} />
                        {c.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-1 text-xs text-slate-500">Bestanden voor externalscripts en alertscripts gaan altijd naar de nodes van het Zabbix-cluster.</p>
            </fieldset>
            <Field label="Extra hostgroep" htmlFor="zt-group" hint="De hosts van de nodes komen er ook in (handig voor tellingen over het cluster).">
              <Input id="zt-group" value={f.host_group} onChange={(e) => set("host_group", e.target.value)} />
            </Field>
          </>
        )}
        <Field
          label="Variabelen"
          htmlFor="zt-conf"
          hint="Regels SLEUTEL=waarde in /etc/zabbix/cf-zbx/<sleutel>.conf (de collector krijgt het pad in CF_ZBX_CONF). ClusterForge zet er zelf CF_NODE, CF_NODE_IP, CF_CLUSTER en PARAM_<VIP> bij."
        >
          <Textarea id="zt-conf" rows={3} className="font-mono text-xs" value={f.conf} onChange={(e) => set("conf", e.target.value)} placeholder="CERT_HOST=clusterforge.jbogaert.be" />
        </Field>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          Aan
        </label>
        {save.isError && <Alert>{errText(save.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuleren
          </Button>
          <Button onClick={submit} disabled={save.isPending || (isNew && !key.trim())}>
            Bewaren
          </Button>
        </div>
      </div>
    </Modal>
  );
}
