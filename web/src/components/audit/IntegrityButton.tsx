"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Badge, Button } from "@/components/ui";
import { copyText } from "@/lib/clipboard";
import { formatWhen } from "@/lib/docs";
import { call } from "@/lib/replace";

// Backlog 75: de hashketen over het logboek. Elke regel krijgt na een halve
// minuut een zegel; de server kijkt de keten elke dag na.

type Problem = {
  event_id: number;
  seq: number;
  kind: "changed" | "deleted" | "chain" | "archive_changed" | "archive_missing";
  action?: string;
  month?: string;
};
type Result = {
  checked_at: string;
  sealed: number;
  archived: number;
  archive_verified: number;
  unsealed: number;
  head: string;
  head_seq: number;
  problems: Problem[];
  more: number;
};
type Out = { last: Result | null };

const key = ["audit", "integrity"] as const;

const kindText: Record<Problem["kind"], string> = {
  changed: "gewijzigd",
  deleted: "verwijderd",
  chain: "zegel aangepast",
  archive_changed: "gewijzigd in het archief",
  archive_missing: "ontbreekt in het archief",
};

export function IntegrityButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Echtheid
      </Button>
      {open && <IntegrityModal onClose={() => setOpen(false)} />}
    </>
  );
}

function IntegrityModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: key,
    queryFn: () => call<Out>("GET", "/audit/integrity"),
  });
  const check = useMutation({
    mutationFn: () => call<Out>("POST", "/audit/integrity"),
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      void qc.invalidateQueries({ queryKey: ["attention"] });
    },
  });
  const r = q.data?.last;
  const bad = r ? r.problems.length + r.more : 0;
  return (
    <Modal title="Echtheid van het logboek" onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Elke regel in het logboek krijgt na een halve minuut een zegel: een
          vingerafdruk van de regel, gekoppeld aan het zegel ervoor. Wie
          achteraf een regel wijzigt of verwijdert, ook rechtstreeks in de
          database, breekt die keten. ClusterForge kijkt de keten elke dag na;
          bij een fout komt er een rode regel in Wat moet ik doen.
        </p>
        {q.error && <Alert>{String(q.error)}</Alert>}
        {check.error && <Alert>{String(check.error)}</Alert>}
        {r ? (
          <>
            <p className="flex flex-wrap items-center gap-2">
              {bad === 0 ? (
                <Badge tone="green">Klopt</Badge>
              ) : (
                <Badge tone="red">
                  {bad === 1 ? "1 probleem" : `${bad} problemen`}
                </Badge>
              )}
              <span>
                Nagekeken {formatWhen(r.checked_at)}:{" "}
                {r.sealed.toLocaleString("nl-BE")} gezegelde regels
                {r.archived > 0 &&
                  `, waarvan ${r.archived.toLocaleString("nl-BE")} in het archief (${r.archive_verified.toLocaleString("nl-BE")} nagekeken tegen het archief)`}
                .
              </span>
            </p>
            {r.unsealed > 0 && (
              <p className="text-amber-700 dark:text-amber-300">
                {r.unsealed.toLocaleString("nl-BE")} regels ouder dan vijf
                minuten hebben nog geen zegel. Na de eerste start zegelt
                ClusterForge het bestaande logboek in delen; dat getal zakt dan
                vanzelf.
              </p>
            )}
            {r.problems.length > 0 && (
              <ul className="space-y-1">
                {r.problems.map((p) => (
                  <li key={`${p.seq}-${p.kind}`}>
                    <Badge tone="red">{kindText[p.kind]}</Badge> regel{" "}
                    {p.event_id}
                    {p.action && (
                      <span className="text-slate-500"> ({p.action})</span>
                    )}
                    {p.month && (
                      <span className="text-slate-500">
                        , archief {p.month}
                      </span>
                    )}
                  </li>
                ))}
                {r.more > 0 && <li>… en nog {r.more}</li>}
              </ul>
            )}
            {r.head && (
              <div>
                <p className="text-xs text-slate-500">
                  Kop van de keten (zegel {r.head_seq}). Noteer hem af en toe
                  buiten ClusterForge: wie ook alle zegels herrekent, verandert
                  deze kop.
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="break-all font-mono text-xs">{r.head}</code>
                  <Button
                    variant="secondary"
                    onClick={() => void copyText(r.head)}
                  >
                    Kopiëren
                  </Button>
                </p>
              </div>
            )}
          </>
        ) : (
          q.data && (
            <p className="text-slate-500">
              Nog niet nagekeken sinds de server startte.
            </p>
          )
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={check.isPending} onClick={() => check.mutate()}>
            {check.isPending ? "Nakijken…" : "Nu nakijken"}
          </Button>
          <a
            href="/api/v1/audit/integrity/seals"
            download
            className="text-brand-600 text-sm underline"
            title="Alle zegels als CSV: elke hash is sha256(vorige hash + digest), zo reken je de keten buiten ClusterForge na."
          >
            Zegels als CSV
          </a>
        </div>
      </div>
    </Modal>
  );
}
