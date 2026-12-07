"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card } from "@/components/ui";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { usePlugins } from "@/lib/plugins";

// ntfy op de Postfix-relay (template 1.1.0, plugin ntfy): hoe je de app
// koppelt, en één knop die de meldingen van ClusterForge hierheen stuurt.

export function NtfyCard({ clusterId, isAdmin }: { clusterId: string; isAdmin: boolean }) {
  const plugins = usePlugins().data;
  const off = plugins?.some((p) => p.key === "ntfy" && !p.enabled) ?? false;
  const [results, setResults] = useState<Record<string, string> | null>(null);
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
            <dd>parameter &quot;Wachtwoord van die ntfy-gebruiker&quot; (tonen bij de parameters)</dd>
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
