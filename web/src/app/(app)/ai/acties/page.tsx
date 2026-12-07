"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionCard } from "@/components/ai/ActionCard";
import { AiStatusLine } from "@/components/ai/parts";
import { Empty, QueryState } from "@/components/inventory/bits";
import { Alert, PageHeader, Select } from "@/components/ui";
import { actionStatusLabel, useAiActions } from "@/lib/ai";
import { useIsAdmin } from "@/lib/inventory";

const statuses = ["pending", "", "done", "failed", "rejected", "expired", "running"];

// Alle voorstellen van de AI: van de assistent, de scan en de AI-API. Een
// voorstel doet niets tot een beheerder het uitvoert; het verloopt vanzelf.
export default function AiActionsPage() {
  const admin = useIsAdmin();
  const [status, setStatus] = useState("pending");
  const q = useAiActions(status, admin);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Voorstellen van de AI"
        description="Wat de AI-assistent, de AI-scan en programma's met een AI-token voorstelden. Uitvoeren gebeurt met jouw rechten en de controles van de gewone knop (op prod de slug, bij hoog risico je wachtwoord of code), en komt in het logboek en het auditlog."
      />
      <AiStatusLine />
      {!admin ? (
        <Alert kind="info">Voorstellen bekijken en uitvoeren is voor beheerders.</Alert>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="ai-actions-status" className="text-slate-600 dark:text-slate-400">
              Tonen
            </label>
            <Select id="ai-actions-status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto">
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s === "" ? "alle" : actionStatusLabel[s]}
                </option>
              ))}
            </Select>
          </div>
          <QueryState q={q}>
            {q.data && q.data.items.length === 0 && (
              <Empty>{status === "pending" ? "Geen voorstellen die op je wachten." : "Geen voorstellen."}</Empty>
            )}
            <div className="space-y-3">
              {q.data?.items.map((a) => (
                <div key={a.id}>
                  <ActionCard a={a} />
                  {(a.conversation_id || a.scan_id) && (
                    <p className="mt-1 px-1 text-xs text-slate-500">
                      {a.conversation_id ? (
                        <Link href={`/ai?gesprek=${a.conversation_id}`} className="underline">
                          naar het gesprek
                        </Link>
                      ) : (
                        <Link href="/ai/scan" className="underline">
                          naar de scan
                        </Link>
                      )}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </QueryState>
        </>
      )}
    </div>
  );
}
