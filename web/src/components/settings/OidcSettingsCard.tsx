"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "@/components/Toast";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiError, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { useMe, useOidcSession } from "@/lib/auth";

type OidcSettings = components["schemas"]["OidcSettings"];
const key = ["security", "oidc"] as const;

/** Instellingen → Inloggen via Authentik (OIDC). Alleen voor beheerders. */
export function OidcSettingsCard() {
  const q = useQuery({ queryKey: key, queryFn: async () => unwrap(await api.GET("/security/oidc")) });
  return (
    <Card title="Inloggen via Authentik">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Een knop &quot;Inloggen met Authentik&quot; op de loginpagina (OpenID Connect). De lokale login met wachtwoord en code blijft altijd
        werken als noodweg. Wie via Authentik inlogt, gebruikt de tweestapsverificatie van Authentik in plaats van die van ClusterForge.
      </p>
      {q.isError && <Alert>Kon de instellingen niet laden.</Alert>}
      {q.data && <Form key={q.data.updated_at ?? "nieuw"} initial={q.data} />}
    </Card>
  );
}

function Form({ initial }: { initial: OidcSettings }) {
  const qc = useQueryClient();
  const me = useMe();
  const viaOidc = useOidcSession();
  const totp = me.data?.user.totp_enabled ?? false;
  const [v, setV] = useState({
    enabled: initial.enabled,
    issuer: initial.issuer,
    client_id: initial.client_id,
    redirect_url: initial.redirect_url,
    button_label: initial.button_label,
    admin_group: initial.admin_group,
    viewer_group: initial.viewer_group,
    auto_create: initial.auto_create,
    link_by_username: false,
    trust_mfa: initial.trust_mfa,
    logout_at_provider: initial.logout_at_provider,
  });
  const [secret, setSecret] = useState("");
  const [clearSecret, setClearSecret] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const auth = viaOidc && !confirm ? {} : totp ? { totp_code: confirm } : { password: confirm };
      unwrap(
        await api.PUT("/security/oidc", {
          body: { ...v, ...(secret ? { client_secret: secret } : {}), ...(clearSecret ? { clear_client_secret: true } : {}), ...auth },
        }),
      );
      setSecret("");
      setConfirm("");
      setClearSecret(false);
      await qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: ["auth", "oidc"] });
      toast("Inloggen via Authentik opgeslagen.");
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_totp") setError("Deze code klopt niet of is al gebruikt.");
      else if (err instanceof ApiError && err.code === "invalid_credentials") setError("Het wachtwoord klopt niet.");
      else setError(err instanceof Error ? err.message : "Opslaan mislukte.");
    } finally {
      setBusy(false);
    }
  }

  async function runTest() {
    setTest(null);
    try {
      setTest(unwrap(await api.POST("/security/oidc/test", { body: { issuer: v.issuer } })));
    } catch (err) {
      setTest({ ok: false, message: err instanceof Error ? err.message : "Test mislukt." });
    }
  }

  const check = (id: string, k: "enabled" | "auto_create" | "link_by_username" | "trust_mfa" | "logout_at_provider", label: string, hint?: string) => (
    <label htmlFor={id} className="flex items-start gap-2 text-sm">
      <input id={id} type="checkbox" className="mt-0.5" checked={v[k]} onChange={(e) => set(k, e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      </span>
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <div className="rounded-md bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
        <p className="font-medium">In Authentik: Applications → Providers → OAuth2/OpenID Provider</p>
        <p className="mt-1">
          Redirect URI (strict): <code className="break-all select-all">{initial.effective_redirect_url}</code>
        </p>
        <p className="mt-1">
          Scopes: openid, profile, email (profile bevat de groepen). Signing key: kies een certificaat (RS256). Client type Confidential met geheim,
          of Public zonder geheim (PKCE).
        </p>
      </div>
      {check("oidc-enabled", "enabled", "Inloggen via Authentik aan")}
      <Field label="Issuer" htmlFor="oidc-issuer" hint="De OpenID Configuration Issuer uit Authentik, bv. https://auth.jbogaert.be/application/o/clusterforge/">
        <div className="flex gap-2">
          <Input id="oidc-issuer" value={v.issuer} onChange={(e) => set("issuer", e.target.value)} placeholder="https://…/application/o/clusterforge/" />
          <Button type="button" variant="secondary" onClick={() => void runTest()} disabled={!v.issuer}>
            Test
          </Button>
        </div>
      </Field>
      {test && <Alert kind={test.ok ? "success" : "error"}>{test.message}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Client ID" htmlFor="oidc-client">
          <Input id="oidc-client" value={v.client_id} onChange={(e) => set("client_id", e.target.value)} />
        </Field>
        <Field
          label="Client secret"
          htmlFor="oidc-secret"
          hint={initial.has_client_secret ? "Er staat een geheim (versleuteld). Leeg laten = ongewijzigd." : "Leeg bij een publieke client."}
        >
          <Input
            id="oidc-secret"
            type="password"
            autoComplete="off"
            value={secret}
            disabled={!initial.can_store_secret}
            placeholder={initial.can_store_secret ? "" : "CF_MASTER_KEY ontbreekt"}
            onChange={(e) => setSecret(e.target.value)}
          />
        </Field>
      </div>
      {initial.has_client_secret && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={clearSecret} onChange={(e) => setClearSecret(e.target.checked)} /> Bewaard geheim wissen (publieke client)
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Groep voor beheerders" htmlFor="oidc-admin" hint="Authentik-groep → rol beheerder">
          <Input id="oidc-admin" value={v.admin_group} onChange={(e) => set("admin_group", e.target.value)} placeholder="clusterforge-admins" />
        </Field>
        <Field label="Groep voor kijkers" htmlFor="oidc-viewer" hint="Wie in geen van beide zit, komt niet binnen">
          <Input id="oidc-viewer" value={v.viewer_group} onChange={(e) => set("viewer_group", e.target.value)} placeholder="clusterforge-viewers" />
        </Field>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Een bestaand account koppelt elke gebruiker zelf, lokaal aangemeld, bij Instellingen → Authentik koppelen. Een Authentik-gebruiker met de naam van een bestaand account komt niet binnen tot die koppeling er is; lokaal aanmelden blijft altijd werken.
      </p>
      {check("oidc-create", "auto_create", "Nieuwe gebruikers meteen een account geven")}
      {check(
        "oidc-trust",
        "trust_mfa",
        "Authentik dwingt MFA af",
        "Aan: elke Authentik-login telt als tweestapsverificatie (voor prodacties). Uit: alleen als Authentik 'mfa' meldt in het token.",
      )}
      {check(
        "oidc-logout",
        "logout_at_provider",
        "Bij uitloggen ook uitloggen bij Authentik",
        "Aan: na een login via Authentik stuurt Uitloggen je ook naar het uitlogscherm van Authentik, zodat de volgende niet zonder wachtwoord binnenkomt.",
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-600 dark:text-slate-400">Meer</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label="Tekst op de knop" htmlFor="oidc-label">
            <Input id="oidc-label" value={v.button_label} onChange={(e) => set("button_label", e.target.value)} />
          </Field>
          <Field label="Redirect URI (vast)" htmlFor="oidc-redirect" hint="Leeg = afgeleid van het adres in je browser">
            <Input id="oidc-redirect" value={v.redirect_url} onChange={(e) => set("redirect_url", e.target.value)} placeholder={initial.effective_redirect_url} />
          </Field>
        </div>
      </details>
      <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
        {!viaOidc && (
          <div className="w-56">
            <Field label={totp ? "Code uit de app" : "Je wachtwoord"} htmlFor="oidc-confirm">
              <Input
                id="oidc-confirm"
                type={totp ? "text" : "password"}
                inputMode={totp ? "numeric" : undefined}
                autoComplete={totp ? "one-time-code" : "current-password"}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
          </div>
        )}
        <Button type="submit" disabled={busy || (!viaOidc && !confirm)}>
          Opslaan
        </Button>
      </div>
    </form>
  );
}
