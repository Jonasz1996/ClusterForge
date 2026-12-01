"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { call } from "@/lib/replace";

// Backlog 27: het logboek doorsturen naar syslog (RFC 5424 over TCP of
// TLS), voor een SIEM zoals Wazuh, Graylog of Splunk.

type SyslogSettings = { enabled: boolean; address: string; tls: boolean; ca_pem: string; facility: number };
type SyslogState = SyslogSettings & {
  cursor: number;
  sent_total: number;
  last_sent_at: string | null;
  last_error: string;
  last_error_at: string | null;
  behind: number;
};

const key = ["settings", "syslog"];

export function SyslogCard({ isAdmin }: { isAdmin: boolean }) {
  const q = useQuery({ queryKey: key, queryFn: () => call<SyslogState>("GET", "/settings/syslog"), refetchInterval: 15_000 });
  return (
    <Card title="Logboek naar syslog">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Elke regel van het logboek gaat binnen enkele seconden als RFC 5424-bericht naar een syslog-server of SIEM, over TCP of TLS. Na een herstart
        gaat ClusterForge verder waar het was; bij het aanzetten begint het bij nu.
      </p>
      {q.isError && <Alert>Kon de instellingen niet laden.</Alert>}
      {q.data && <Form key={JSON.stringify([q.data.enabled, q.data.address, q.data.tls, q.data.ca_pem, q.data.facility])} st={q.data} isAdmin={isAdmin} />}
    </Card>
  );
}

function Form({ st, isAdmin }: { st: SyslogState; isAdmin: boolean }) {
  const qc = useQueryClient();
  const [f, setF] = useState<SyslogSettings>({ enabled: st.enabled, address: st.address, tls: st.tls, ca_pem: st.ca_pem, facility: st.facility });
  const [test, setTest] = useState<{ ok: boolean; error?: string } | null>(null);
  const save = useMutation({
    mutationFn: (s: SyslogSettings) => call<SyslogState>("PUT", "/settings/syslog", s),
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      toast(d.enabled ? "Doorsturen staat aan." : "Doorsturen staat uit.");
    },
  });
  const probe = useMutation({
    mutationFn: (s: SyslogSettings) => call<{ ok: boolean; error?: string }>("POST", "/settings/syslog/test", s),
    onSuccess: setTest,
  });
  const submit = async () => {
    const msg = f.enabled
      ? `Het logboek doorsturen naar ${f.address || "?"} via ${f.tls ? "TLS" : "TCP (onversleuteld)"}? Het begint bij nu.`
      : "Doorsturen naar syslog uitzetten?";
    if (await askConfirm(msg, { confirmLabel: "Bewaren" })) save.mutate(f);
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {st.enabled ? <Badge tone={st.last_error ? "red" : "green"}>{st.last_error ? "fout" : "aan"}</Badge> : <Badge tone="slate">uit</Badge>}
        {st.enabled && (
          <span className="text-xs text-slate-500">
            {st.sent_total} verstuurd
            {st.last_sent_at && `, laatst ${new Date(st.last_sent_at).toLocaleString("nl-BE")}`}
            {st.behind > 0 && `, ${st.behind} wachten`}
          </span>
        )}
      </div>
      {st.enabled && st.last_error && (
        <Alert>
          {st.last_error}
          {st.last_error_at && ` (${new Date(st.last_error_at).toLocaleString("nl-BE")})`}. ClusterForge probeert het elke 5 seconden opnieuw en stuurt
          daarna alles wat wachtte.
        </Alert>
      )}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={f.enabled} disabled={!isAdmin} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        <span className="font-medium">Doorsturen</span>
      </label>
      <Field label="Syslog-server" htmlFor="sl-addr" hint="host:poort. Zonder poort: 6514 met TLS, 514 zonder.">
        <Input id="sl-addr" value={f.address} disabled={!isAdmin} placeholder="siem.thuis:6514" onChange={(e) => setF({ ...f, address: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.tls} disabled={!isAdmin} onChange={(e) => setF({ ...f, tls: e.target.checked })} />
          <span>TLS (aangeraden)</span>
        </label>
        <Field label="Facility" htmlFor="sl-fac">
          <Select id="sl-fac" value={String(f.facility)} disabled={!isAdmin} onChange={(e) => setF({ ...f, facility: Number(e.target.value) })}>
            {[16, 17, 18, 19, 20, 21, 22, 23].map((n) => (
              <option key={n} value={n}>
                local{n - 16}
              </option>
            ))}
            <option value={4}>auth</option>
            <option value={10}>authpriv</option>
          </Select>
        </Field>
      </div>
      {f.tls && (
        <Field label="CA-certificaat (PEM, optioneel)" htmlFor="sl-ca" hint="Voor een server met een eigen CA. Leeg: de gewone systeem-CA's.">
          <Textarea id="sl-ca" rows={3} value={f.ca_pem} disabled={!isAdmin} onChange={(e) => setF({ ...f, ca_pem: e.target.value })} />
        </Field>
      )}
      {save.isError && <Alert>{save.error instanceof Error ? save.error.message : "Bewaren mislukte."}</Alert>}
      {probe.isError && <Alert>{probe.error instanceof Error ? probe.error.message : "Test mislukte."}</Alert>}
      {test && (test.ok ? <Alert kind="info">Testbericht verstuurd. Kijk in de syslog-server of het aankwam.</Alert> : <Alert>{test.error}</Alert>)}
      {isAdmin && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={probe.isPending || !f.address} onClick={() => probe.mutate(f)}>
            Testbericht sturen
          </Button>
          <Button disabled={save.isPending} onClick={() => void submit()}>
            Bewaren…
          </Button>
        </div>
      )}
    </div>
  );
}
