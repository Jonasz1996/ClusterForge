"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError, api, setReauthHandler, unwrap } from "@/lib/api/client";

export const REAUTH_CHANNEL = "cf-oidc-reauth";
export type ReauthMessage = { type: "cf-oidc-reauth"; ok: boolean; error?: string };

// ReauthDialog vraagt een gevoelige wijziging te bevestigen als de sessie via
// Authentik loopt en de laatste aanmelding meer dan 5 minuten oud is. Lokaal
// bevestigen met het ClusterForge-wachtwoord of de TOTP-code kan altijd, ook
// als Authentik plat ligt (opdracht Jonas 7/12: alles werkt standalone);
// opnieuw aanmelden bij Authentik is een extra mogelijkheid. Het venster van
// Authentik opent pas na een klik: anders houdt de pop-upblokkering het
// tegen. Daarna gaat de wijziging vanzelf door.
export function ReauthDialog() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setReauthHandler(
      () =>
        new Promise<boolean>((resolve) => {
          // Een tweede vraag terwijl het venster al openstaat wacht mee.
          const prev = resolver.current;
          resolver.current = (ok) => {
            prev?.(ok);
            resolve(ok);
          };
          setError(null);
          setWaiting(false);
          setPassword("");
          setCode("");
          setOpen(true);
        }),
    );
    return () => setReauthHandler(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const done = (m: unknown) => {
      const msg = m as ReauthMessage;
      if (!msg || msg.type !== "cf-oidc-reauth") return;
      if (msg.ok) {
        finish(true);
      } else {
        setWaiting(false);
        setError(msg.error || "Bevestigen via Authentik lukte niet.");
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin) done(e.data);
    };
    window.addEventListener("message", onMessage);
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(REAUTH_CHANNEL);
      ch.onmessage = (e) => done(e.data);
    } catch {
      ch = null;
    }
    return () => {
      window.removeEventListener("message", onMessage);
      ch?.close();
    };
  }, [open]);

  function finish(ok: boolean) {
    const r = resolver.current;
    resolver.current = null;
    setOpen(false);
    setWaiting(false);
    r?.(ok);
  }

  function start() {
    setError(null);
    setWaiting(true);
    const w = window.open("/api/v1/auth/oidc/start?mode=reauth", "cf-oidc-reauth", "popup,width=520,height=720");
    if (!w) {
      setWaiting(false);
      setError("Je browser hield het venster tegen. Sta pop-ups toe voor ClusterForge en probeer opnieuw.");
    }
  }

  async function confirmLocal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      unwrap(await api.POST("/auth/reauth", { body: { password: password || undefined, totp_code: code || undefined } }));
      finish(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Bevestigen lukte niet.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;
  return (
    <Modal title="Bevestig deze wijziging" onClose={() => finish(false)}>
      <div className="space-y-4 text-sm">
        {error && <Alert>{error}</Alert>}
        <p>Dit is een gevoelige wijziging. Bevestig met je ClusterForge-wachtwoord, of met de code van je tweestapsverificatie als je die hebt.</p>
        <form onSubmit={confirmLocal} className="space-y-3">
          <Field label="Wachtwoord" htmlFor="reauth-password">
            <Input id="reauth-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Code (tweestapsverificatie)" htmlFor="reauth-code" hint="Met tweestapsverificatie volstaat de code.">
            <Input id="reauth-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || (!password && !code)}>
              {busy ? "Bevestigen…" : "Bevestigen"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => finish(false)}>
              Annuleren
            </Button>
          </div>
        </form>
        <p className="text-slate-600 dark:text-slate-400">Of meld je opnieuw aan bij Authentik (met je tweede factor):</p>
        <Button variant="ghost" onClick={start} disabled={waiting}>
          {waiting ? "Wacht op Authentik…" : "Aanmelden bij Authentik"}
        </Button>
      </div>
    </Modal>
  );
}
