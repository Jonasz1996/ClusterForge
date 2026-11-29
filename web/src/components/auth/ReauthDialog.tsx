"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button } from "@/components/ui";
import { setReauthHandler } from "@/lib/api/client";

export const REAUTH_CHANNEL = "cf-oidc-reauth";
export type ReauthMessage = { type: "cf-oidc-reauth"; ok: boolean; error?: string };

// ReauthDialog vraagt opnieuw aan te melden bij Authentik als een gevoelige
// wijziging dat nodig heeft (sessie via Authentik, laatste aanmelding meer
// dan 5 minuten oud). Het venster opent pas na een klik: anders houdt de
// pop-upblokkering het tegen. Daarna gaat de wijziging vanzelf door.
export function ReauthDialog() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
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

  if (!open) return null;
  return (
    <Modal title="Bevestig via Authentik" onClose={() => finish(false)}>
      <div className="space-y-4 text-sm">
        {error && <Alert>{error}</Alert>}
        <p>
          Dit is een gevoelige wijziging. Je bent via Authentik ingelogd, dus bevestig je door opnieuw aan te melden bij
          Authentik (met je tweede factor). Daarna gaat de wijziging vanzelf door.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={start} disabled={waiting}>
            {waiting ? "Wacht op Authentik…" : "Aanmelden bij Authentik"}
          </Button>
          <Button variant="ghost" onClick={() => finish(false)}>
            Annuleren
          </Button>
        </div>
      </div>
    </Modal>
  );
}
