"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card, Input } from "@/components/ui";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { useOidcSession } from "@/lib/auth";
import { copyText } from "@/lib/clipboard";
import { usePlugins } from "@/lib/plugins";

type EnvResult = { cluster: string; app: string; hostname: string; state: string; error?: string };

// AppToken toont het token van app-<naam> voor een app buiten
// ClusterForge: pas na je code of wachtwoord, en het komt in het logboek.
// Met read het leestoken van read-<naam> (ntfy_readers); met admin het
// wachtwoord van de ntfy-beheerder (ntfy_user).
function AppToken({ clusterId, app = "", read = false, admin = false }: { clusterId: string; app?: string; read?: boolean; admin?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState("");
  const viaOidc = useOidcSession();
  const [value, setValue] = useState<string | null>(null);
  const reveal = useMutation({
    mutationFn: async () => {
      const auth = /^\d{6}$/.test(code) ? { password: code, totp_code: code } : { password: code };
      if (admin) return unwrap(await api.POST("/ntfy/{clusterId}/password", { params: { path: { clusterId } }, body: auth })).password;
      return unwrap(await api.POST("/ntfy/{clusterId}/token", { params: { path: { clusterId } }, body: { app, read, ...auth } })).token;
    },
    onSuccess: (r) => {
      setValue(r);
      setAsking(false);
      setCode("");
    },
  });
  if (value !== null) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <code className="break-all text-xs">{value}</code>
        <Button variant="ghost" onClick={() => void copyText(value)}>
          Kopiëren
        </Button>
        <Button variant="ghost" onClick={() => setValue(null)}>
          Verbergen
        </Button>
      </span>
    );
  }
  if (!asking) {
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        {admin ? "Wachtwoord tonen…" : "Token tonen…"}
      </Button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          reveal.mutate();
        }}
      >
        {!viaOidc && (
          <Input
            type="password"
            autoComplete="off"
            className="w-40"
            placeholder="Code of wachtwoord"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
          />
        )}
        <Button type="submit" disabled={reveal.isPending || (!viaOidc && code === "")}>
          Tonen
        </Button>
        <Button variant="ghost" type="button" onClick={() => setAsking(false)}>
          Annuleren
        </Button>
      </form>
      {reveal.error && <Alert>{reveal.error instanceof ApiError ? reveal.error.message : "Mislukt."}</Alert>}
    </span>
  );
}

// ntfy op de Postfix-relay (template 1.1.0, plugin ntfy): hoe je de app
// koppelt, en één knop die de meldingen van ClusterForge hierheen stuurt.

export function NtfyCard({ clusterId, isAdmin }: { clusterId: string; isAdmin: boolean }) {
  const plugins = usePlugins().data;
  const off = plugins?.some((p) => p.key === "ntfy" && !p.enabled) ?? false;
  const [results, setResults] = useState<Record<string, string> | null>(null);
  const [envResults, setEnvResults] = useState<EnvResult[] | null>(null);
  const env = useMutation({
    mutationFn: async () => unwrap(await api.POST("/ntfy/{clusterId}/env", { params: { path: { clusterId } } })).results,
    onSuccess: (r) => setEnvResults(r),
    onError: (e) => toast(e instanceof ApiError ? e.message : "Mislukt.", "error"),
  });
  const q = useQuery({
    queryKey: ["ntfy", clusterId],
    queryFn: async () => unwrap(await api.GET("/ntfy/{clusterId}", { params: { path: { clusterId } } })),
    enabled: !off,
  });
  const use = useMutation({
    mutationFn: async (replace: boolean) =>
      unwrap(await api.POST("/ntfy/{clusterId}/use", { params: { path: { clusterId } }, body: { replace } })).results,
    onSuccess: (r) => {
      setResults(r);
      toast(Object.values(r).every((v) => !v) ? "Meldingen gaan nu naar ntfy; testmelding verstuurd." : "Gezet, maar de testmelding lukte niet.");
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : "Mislukt.", "error"),
  });
  if (off) return null;
  const d = q.data;
  return (
    <Card title="ntfy">
      {q.isError && <Alert>{q.error instanceof ApiError ? q.error.message : "Laden mislukte."}</Alert>}
      {d && !d.available && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Deze relay draait een oudere versie van de template zonder ntfy. Kies bij de parameters versie 1.1.0, zet <b>ntfy-server erbij</b> aan en
          kies Toepassen.
        </p>
      )}
      {d && d.available && !d.on && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          ntfy staat uit. Zet bij de parameters <b>ntfy-server erbij</b> aan en kies Toepassen.
        </p>
      )}
      {d && d.available && d.on && (
        <>
          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-slate-500">Server in de app</dt>
            <dd className="font-mono">{d.url}</dd>
            <dt className="text-slate-500">Gebruiker</dt>
            <dd className="font-mono">{d.user}</dd>
            <dt className="text-slate-500">Wachtwoord</dt>
            <dd>{isAdmin ? <AppToken clusterId={clusterId} admin /> : "alleen voor beheerders"}</dd>
            <dt className="text-slate-500">Topic</dt>
            <dd className="font-mono">{d.topic}</dd>
          </dl>
          {isAdmin && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={() => use.mutate(true)} disabled={use.isPending}>
                Meldingen van ClusterForge hierheen
              </Button>
              <Button variant="secondary" onClick={() => use.mutate(false)} disabled={use.isPending}>
                Als extra kanaal erbij
              </Button>
            </div>
          )}
          {results && (
            <ul className="mt-2 space-y-1 text-sm">
              {Object.entries(results).map(([name, err]) => (
                <li key={name} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{name}</span>
                  {err ? <Badge tone="red">{err}</Badge> : <Badge tone="green">testmelding verstuurd</Badge>}
                </li>
              ))}
            </ul>
          )}
          {d.apps.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-medium">Apps met een eigen ntfy-gebruiker</h4>
              <p className="text-xs text-slate-500">
                Gebruiker app-&lt;naam&gt;, mag alleen sturen op de topics &lt;naam&gt; en &lt;naam&gt;-*. Apps van ClusterForge krijgen NTFY_URL,
                NTFY_TOKEN en NTFY_TOPIC vanzelf in /etc/clusterforge/ntfy.env (om het kwartier; de app leest het bij haar volgende start).
              </p>
              <ul className="mt-1 space-y-1 text-sm">
                {d.apps.map((a) => (
                  <li key={a} className="flex flex-wrap items-center gap-2">
                    <span className="w-28 font-mono">app-{a}</span>
                    {isAdmin && <AppToken clusterId={clusterId} app={a} />}
                  </li>
                ))}
              </ul>
              {(d.readers ?? []).length > 0 && (
                <>
                  <h4 className="mt-3 text-sm font-medium">Lezers van alle app-topics</h4>
                  <p className="text-xs text-slate-500">
                    Gebruiker read-&lt;naam&gt;, mag alle topics hierboven alleen lezen; op elke node hetzelfde token. Apps van ClusterForge
                    krijgen het vanzelf als NTFY_READ_TOKEN (media: het Meldingscentrum).
                  </p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {(d.readers ?? []).map((a) => (
                      <li key={a} className="flex flex-wrap items-center gap-2">
                        <span className="w-28 font-mono">read-{a}</span>
                        {isAdmin && <AppToken clusterId={clusterId} app={a} read />}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {isAdmin && (
                <Button variant="secondary" className="mt-2" onClick={() => env.mutate()} disabled={env.isPending}>
                  {env.isPending ? "Bezig…" : "Nu naar de apps van ClusterForge sturen"}
                </Button>
              )}
              {envResults && (
                <ul className="mt-2 space-y-1 text-sm">
                  {envResults.length === 0 && <li className="text-slate-500">Geen apps van ClusterForge uit deze lijst gevonden.</li>}
                  {envResults.map((r) => (
                    <li key={r.cluster + r.hostname} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {r.cluster} / {r.hostname}
                      </span>
                      <Badge tone={r.state === "fout" ? "red" : r.state === "nieuw" ? "blue" : "green"}>
                        {r.state === "nieuw" ? "gezet" : r.state === "gelijk" ? "al goed" : r.error || "fout"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            &quot;Hierheen&quot; zet elk bestaand ntfy-kanaal van{" "}
            <Link href="/instellingen#meldingen" className="text-brand-700 hover:underline dark:text-sky-300">
              Meldingen
            </Link>{" "}
            op deze server (via het VIP, met een eigen token dat alleen mag sturen); zonder ntfy-kanaal komt er een bij. Abonneer je in de app op het
            topic.
          </p>
        </>
      )}
    </Card>
  );
}
