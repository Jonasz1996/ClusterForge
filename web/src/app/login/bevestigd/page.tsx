"use client";

import { useEffect, useState } from "react";
import { REAUTH_CHANNEL, type ReauthMessage } from "@/components/auth/ReauthDialog";

// Hier komt het venster van "opnieuw bevestigen via Authentik" uit. Het
// meldt de uitkomst aan ClusterForge in het andere tabblad en sluit.
export default function ReauthDonePage() {
  const [msg, setMsg] = useState<ReauthMessage | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m: ReauthMessage = { type: "cf-oidc-reauth", ok: q.get("ok") === "1", error: q.get("fout") ?? undefined };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMsg(m);
    try {
      new BroadcastChannel(REAUTH_CHANNEL).postMessage(m);
    } catch {
      /* oude browser: alleen opener */
    }
    window.opener?.postMessage(m, window.location.origin);
    if (m.ok) setTimeout(() => window.close(), 800);
  }, []);
  return (
    <main className="flex min-h-screen items-center justify-center px-4 text-center text-sm">
      <title>Bevestigd · ClusterForge</title>
      {!msg ? null : msg.ok ? (
        <p>Bevestigd via Authentik. Dit venster sluit vanzelf; je kunt verder in ClusterForge.</p>
      ) : (
        <div className="max-w-sm space-y-2">
          <p className="font-medium text-red-700 dark:text-red-300">Bevestigen via Authentik lukte niet.</p>
          <p>{msg.error}</p>
          <button type="button" className="text-brand-600 underline" onClick={() => window.close()}>
            Venster sluiten
          </button>
        </div>
      )}
    </main>
  );
}
