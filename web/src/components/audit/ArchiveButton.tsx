"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, Field, Select } from "@/components/ui";
import { archiveUrl, useAuditArchive, useSetAuditArchive } from "@/lib/audit";

const choices = [0, 12, 24, 36, 60, 120];

const label = (m: number) =>
  m === 0
    ? "Alles in het logboek houden (uit)"
    : `${m} maanden in het logboek, ouder naar het archief`;

const size = (b: number) =>
  b > 1_000_000
    ? `${(b / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1000))} kB`;

// ArchiveButton opent de bewaartermijn van het logboek en de gearchiveerde
// maanden. Alleen voor beheerders.
export function ArchiveButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Archief
      </Button>
      {open && <ArchiveModal onClose={() => setOpen(false)} />}
    </>
  );
}

function ArchiveModal({ onClose }: { onClose: () => void }) {
  const archive = useAuditArchive();
  const save = useSetAuditArchive();
  const [keep, setKeep] = useState<number | null>(null);
  const a = archive.data;
  const value = keep ?? a?.keep_months ?? 0;
  return (
    <Modal title="Archief van het logboek" onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Oude maanden gaan gecomprimeerd naar het archief. Ze blijven in de
          database van ClusterForge (en dus in elke back-up) en zijn hieronder
          per maand te downloaden. Wat in het archief zit, staat niet meer in de
          lijst en telt niet meer mee voor rapporten en &quot;Wat is er
          stuk&quot;. Het verwijderen van clusters en nodes blijft altijd in het
          logboek.
        </p>
        {archive.error && <Alert>{String(archive.error)}</Alert>}
        {a && (
          <>
            <p>
              Nu in het logboek:{" "}
              <strong>{a.events.toLocaleString("nl-BE")}</strong> regels
              {a.oldest && (
                <> sinds {new Date(a.oldest).toLocaleDateString("nl-BE")}</>
              )}
              .
            </p>
            <Field
              label="Bewaartermijn"
              htmlFor="archief-termijn"
              hint={`Minstens ${a.min_months} maanden; de database houdt zich daar zelf ook aan.`}
            >
              <Select
                id="archief-termijn"
                value={value}
                onChange={(e) => setKeep(Number(e.target.value))}
              >
                {choices.map((m) => (
                  <option key={m} value={m}>
                    {label(m)}
                  </option>
                ))}
              </Select>
            </Field>
            {save.error && <Alert>{String(save.error)}</Alert>}
            {save.isSuccess && keep === null && (
              <Alert kind="success">
                Bewaard. Het archiveren loopt binnen enkele uren, een maand per
                keer.
              </Alert>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Sluiten
              </Button>
              <Button
                disabled={save.isPending || value === a.keep_months}
                onClick={() =>
                  save.mutate(value, { onSuccess: () => setKeep(null) })
                }
              >
                Bewaren
              </Button>
            </div>
            <div>
              <h3 className="mb-2 font-semibold">Gearchiveerde maanden</h3>
              {a.months.length === 0 ? (
                <p className="text-slate-500">Nog niets gearchiveerd.</p>
              ) : (
                <table className="w-full text-left">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="py-1">Maand</th>
                      <th>Regels</th>
                      <th>Grootte</th>
                      <th>Controle (sha256)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {a.months.map((m) => (
                      <tr
                        key={m.month}
                        className="border-t border-slate-200 dark:border-slate-800"
                      >
                        <td className="py-1">{m.month}</td>
                        <td>{m.rows.toLocaleString("nl-BE")}</td>
                        <td>{size(m.bytes)}</td>
                        <td className="font-mono text-xs" title={m.sha256}>
                          {m.sha256.slice(0, 12)}…
                        </td>
                        <td className="text-right">
                          <a
                            className="text-brand-700 hover:underline dark:text-brand-400"
                            href={archiveUrl(m.month)}
                          >
                            Downloaden
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
