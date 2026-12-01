"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { toast } from "@/components/Toast";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { meQueryKey, useMe } from "@/lib/auth";

// AuthentikLinkCard (backlog 288, SSO-principe van Jonas): je eigen account
// koppel je zelf aan Authentik; ClusterForge koppelt nooit vanzelf. Lokaal
// aanmelden blijft altijd werken.
export function AuthentikLinkCard() {
  const qc = useQueryClient();
  const me = useMe();
  const oidc = useQuery({
    queryKey: ["auth", "oidc"],
    queryFn: async () => unwrap(await api.GET("/auth/oidc")),
    staleTime: 60_000,
    retry: false,
  });
  // Terug van Authentik: ?authentik=gekoppeld of ?authentik_fout=…
  const [msg] = useState<{ ok: boolean; text: string } | null>(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search);
    const fout = q.get("authentik_fout");
    if (q.get("authentik") === "gekoppeld") return { ok: true, text: "Je account is aan Authentik gekoppeld." };
    if (fout) return { ok: false, text: fout.charAt(0).toUpperCase() + fout.slice(1) + "." };
    return null;
  });
  const [password, setPassword] = useState("");
  // De melding staat op de kaart; de adresbalk mag weer schoon.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has("authentik") && !q.has("authentik_fout")) return;
    q.delete("authentik");
    q.delete("authentik_fout");
    const rest = q.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  }, []);

  const unlink = useMutation({
    mutationFn: async () => unwrap(await api.POST("/auth/oidc/unlink", { body: { password } })),
    onSuccess: () => {
      setPassword("");
      void qc.invalidateQueries({ queryKey: meQueryKey });
      toast("Ontkoppeld van Authentik; je andere sessies zijn afgemeld.");
    },
  });

  if (!oidc.data?.enabled || !me.data) return null;
  const linked = me.data.authentik_linked ?? false;
  const local = me.data.auth_method === "password";
  const err = unlink.error instanceof ApiError ? unlink.error.message : null;

  return (
    <Card title="Authentik koppelen">
      <div className="space-y-3 text-sm">
        {msg && <Alert kind={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        <p className="text-slate-600 dark:text-slate-400">
          Met een koppeling meld je je ook via Authentik aan op dit account. Je gebruikersnaam, wachtwoord en code blijven
          altijd werken, ook als Authentik plat ligt. ClusterForge koppelt nooit vanzelf.
        </p>
        {linked ? (
          <>
            <p>
              Dit account is <span className="font-medium">gekoppeld</span> aan Authentik.
            </p>
            <Field label="Je lokale wachtwoord" htmlFor="authentik-unlink-pw" hint="Zo weet ClusterForge dat je daarna nog lokaal kan aanmelden">
              <Input
                id="authentik-unlink-pw"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {err && <Alert>{err}</Alert>}
            <Button
              type="button"
              variant="secondary"
              disabled={!password || unlink.isPending}
              onClick={async () => {
                if (
                  await askConfirm("Dit account ontkoppelen van Authentik?", {
                    confirmLabel: "Ontkoppelen",
                    what: "Aanmelden via Authentik op dit account kan daarna niet meer; je andere sessies worden afgemeld.",
                    undo: "Opnieuw koppelen kan hier, lokaal aangemeld.",
                  })
                )
                  unlink.mutate();
              }}
            >
              Ontkoppelen…
            </Button>
          </>
        ) : local ? (
          <Button
            type="button"
            onClick={async () => {
              if (
                await askConfirm("Dit account aan je Authentik-gebruiker koppelen?", {
                  confirmLabel: "Naar Authentik",
                  what: "Je meldt je aan bij Authentik; de gebruiker waarmee je dat doet, wordt aan dit account gekoppeld.",
                  undo: "Ontkoppelen kan hier, met je lokale wachtwoord.",
                })
              )
                // Een API-redirect naar Authentik, geen Next.js-pagina.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign(`${window.location.origin}/api/v1/auth/oidc/start?mode=link`);
            }}
          >
            Koppelen aan Authentik…
          </Button>
        ) : (
          <p>Koppelen kan alleen als je lokaal aangemeld bent (gebruiker, wachtwoord en code).</p>
        )}
      </div>
    </Card>
  );
}
