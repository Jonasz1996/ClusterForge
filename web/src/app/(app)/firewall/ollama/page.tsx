"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "@/components/Toast";
import { ago, Empty, QueryState } from "@/components/inventory/bits";
import { Alert, Badge, Button, Card, Field, PageHeader, Textarea } from "@/components/ui";
import { useIsAdmin } from "@/lib/inventory";
import { useOllamaAccess, useSaveOllamaAccess, useSyncOllamaAccess, type OllamaAccess, type OllamaAccessTarget } from "@/lib/ai";

const kindLabel: Record<string, string> = { media: "mediacluster", clusterforge: "ClusterForge", extra: "extra" };

const modeLabel: Record<string, { label: string; tone: "green" | "amber" | "slate" }> = {
  managed: { label: "firewall beheerd", tone: "green" },
  preview: { label: "firewall op voorbeeld", tone: "amber" },
  off: { label: "firewall niet beheerd", tone: "slate" },
};

// Toegang tot Ollama (plugin ollama-toegang, Jonas 7/12): de nodes van een
// mediacluster met de AI-assistent, en ClusterForge zelf met de plugin AI,
// mogen naar de Ollama-poort op de AI-machine; de rest niet. ClusterForge
// zet daarvoor alleen eigen firewallregels op de AI-machine en raakt Ollama
// zelf nooit aan.
export default function OllamaAccessPage() {
  const admin = useIsAdmin();
  const q = useOllamaAccess();
  const sync = useSyncOllamaAccess();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Toegang tot Ollama"
        description="Wie Ollama op de AI-machine gebruikt (de mediaclusters met de AI-assistent en ClusterForge met de plugin AI) mag naar de Ollama-poort, en alleen die. ClusterForge zet daarvoor eigen regels in de firewall van de AI-machine; Ollama zelf beheert of verandert het niet."
        actions={
          admin && (
            <Button
              variant="secondary"
              disabled={sync.isPending}
              onClick={() => sync.mutate(undefined, { onSuccess: () => toast("Regels bijgewerkt.") })}
            >
              {sync.isPending ? "Bezig…" : "Nu bijwerken"}
            </Button>
          )
        }
      />
      {sync.isError && <Alert>{sync.error.message}</Alert>}
      <QueryState q={q}>
        {q.data && (
          <>
            {q.data.error && <Alert>Laatste keer bijwerken mislukte: {q.data.error}</Alert>}
            <p className="text-xs text-slate-500">
              {q.data.synced_at ? `Bijgewerkt ${ago(q.data.synced_at)}.` : "Nog niet bijgewerkt."} ClusterForge werkt de regels elke 2 minuten
              bij, en meteen na een wijziging hier.
            </p>
            {q.data.targets.length === 0 ? (
              <Empty>
                Niemand gebruikt Ollama: geen mediacluster met de AI-assistent en de plugin AI staat uit. Er staan dus ook geen regels.
              </Empty>
            ) : (
              q.data.targets.map((t) => <TargetCard key={t.host + ":" + t.port} t={t} />)
            )}
            {admin && <SettingsCard key={q.data.settings.updated_at ?? "standaard"} data={q.data} />}
          </>
        )}
      </QueryState>
    </div>
  );
}

function TargetCard({ t }: { t: OllamaAccessTarget }) {
  const mode = modeLabel[t.firewall];
  const missing = t.rules.filter((r) => !r.present).length;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>Ollama op {t.hostname || t.host}</span>
          <span className="font-mono text-xs font-normal text-slate-500">
            {t.host}:{t.port}
          </span>
          {mode ? <Badge tone={mode.tone}>{mode.label}</Badge> : <Badge>geen node in ClusterForge</Badge>}
          {t.node_id && t.rules.length > 0 && (missing === 0 ? <Badge tone="green">regels staan</Badge> : <Badge tone="amber">{missing} regel(s) ontbreken</Badge>)}
        </span>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-400">Gebruikt door: {t.users.join(", ")}.</p>
      {t.node_id && t.firewall !== "managed" && (
        <Alert kind="info">
          ClusterForge laat de firewall van {t.hostname || t.host} ongemoeid: die staat hier niet op beheerd. Staat ufw daar uit, dan is er
          niets nodig. Staat ufw aan, laat dan TCP {t.port} toe vanaf de bronnen hieronder (
          <code>ufw allow from &lt;bron&gt; to any port {t.port} proto tcp</code>). Op beheerd zetten (
          <Link href="/firewall?tab=nodes" className="underline">
            Firewall → Nodes
          </Link>
          ) kan ook, maar dan beheert ClusterForge alle regels van die machine.
        </Alert>
      )}
      {!t.node_id && (
        <Alert kind="info">
          {t.host} is geen node in ClusterForge (of heeft geen agent), dus ClusterForge zet daar niets. Laat op de firewall van die machine
          (of op OPNsense) TCP {t.port} toe vanaf de bronnen hieronder.
        </Alert>
      )}
      {t.notes.length > 0 && (
        <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-amber-800 dark:text-amber-300">
          {t.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Mag naar TCP {t.port}</h3>
          {t.sources.length === 0 ? (
            <p className="text-sm text-slate-500">Nog niemand.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {t.sources.map((s) => (
                <li key={s.address} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs">{s.address}</span>
                  <span className="text-slate-600 dark:text-slate-400">{s.label}</span>
                  <Badge>{kindLabel[s.kind] ?? s.kind}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        {t.node_id && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Regels op {t.hostname || t.host}</h3>
            {t.rules.length === 0 ? (
              <p className="text-sm text-slate-500">Geen.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {t.rules.map((r, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    {r.present ? <Badge tone="green">staat</Badge> : <Badge tone="amber">ontbreekt</Badge>}
                    <span>
                      {r.action === "open" ? `open voor ${r.source}` : `dicht voor alle andere`} (tcp {t.port})
                    </span>
                    <span className="text-xs text-slate-500">{r.comment}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {t.blocked.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold">Tegengehouden de laatste 24 uur</h3>
          <ul className="space-y-1 text-sm">
            {t.blocked.map((b) => (
              <li key={b.source}>
                <span className="font-mono text-xs">{b.source}</span>: {b.count}× (laatst {ago(b.last_seen)})
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-500">Hoort een van die adressen erbij, zet het dan bij de extra bronnen hieronder.</p>
        </div>
      )}
    </Card>
  );
}

function SettingsCard({ data }: { data: OllamaAccess }) {
  const save = useSaveOllamaAccess();
  const [extra, setExtra] = useState(data.settings.extra_sources.join("\n"));
  const [only, setOnly] = useState(data.settings.only_allowed);
  const submit = () =>
    save.mutate(
      {
        extra_sources: extra
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        only_allowed: only,
      },
      { onSuccess: () => toast("Bewaard; de regels zijn bijgewerkt.") },
    );
  return (
    <Card title="Instellingen">
      <div className="space-y-4">
        <Field
          label="Extra bronnen"
          htmlFor="ollama-extra"
          hint="Adressen of subnetten die ook naar Ollama mogen (één per regel), zoals de pc van de beheerder. AI-verslag draait op de AI-machine zelf en heeft niets nodig."
        >
          <Textarea id="ollama-extra" rows={3} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="192.168.90.10" />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          <span>
            Alleen de toegelaten bronnen: een eigen regel zet de Ollama-poort dicht voor alle andere adressen. Gebruikt nog iets anders
            Ollama vanaf een andere machine (zoals de pentest), zet dat adres dan eerst bij de extra bronnen.
          </span>
        </label>
        {save.isError && <Alert>{save.error.message}</Alert>}
        <Button onClick={submit} disabled={save.isPending}>
          {save.isPending ? "Bewaren…" : "Bewaren"}
        </Button>
      </div>
    </Card>
  );
}
