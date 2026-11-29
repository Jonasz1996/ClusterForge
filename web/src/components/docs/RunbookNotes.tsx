"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Alert, Button, Field, Textarea } from "@/components/ui";
import { formatWhen, useRunbookNotes, useSetRunbookNote, type RunbookNoteSection } from "@/lib/docs";

const maxNote = 3000;

// RunbookNotesButton laat een beheerder eigen notities bij de hoofdstukken
// van het draaiboek schrijven: wat de template niet weet, zoals een omweg
// of wie je belt. Ze staan onder het hoofdstuk en gaan mee naar GitHub.
export function RunbookNotesButton({ cluster, name }: { cluster: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Eigen notities
      </Button>
      {open && <NotesModal cluster={cluster} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function NotesModal({ cluster, name, onClose }: { cluster: string; name: string; onClose: () => void }) {
  const notes = useRunbookNotes(cluster);
  const save = useSetRunbookNote(cluster);
  const [draft, setDraft] = useState<Partial<Record<RunbookNoteSection, string>>>({});
  const [saved, setSaved] = useState(false);
  const sections = notes.data?.sections ?? [];
  const changed = sections.filter((s) => draft[s.section] !== undefined && draft[s.section]!.trim() !== s.text);
  const tooLong = sections.some((s) => (draft[s.section] ?? s.text).length > maxNote);

  const submit = async () => {
    setSaved(false);
    for (const s of changed) {
      await save.mutateAsync({ section: s.section, text: draft[s.section]!.trim() });
    }
    setDraft({});
    setSaved(true);
  };

  return (
    <Modal title={`Eigen notities: ${name}`} onClose={onClose} wide>
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Wat de template niet weet: een eigenaardigheid, een omweg, wie je belt. Elke notitie komt onder haar hoofdstuk in het
          draaiboek, met je naam en de datum, en gaat mee naar GitHub. Lijsten, vet en code blijven; links en HTML gaan
          eruit. Een lege notitie haalt ze weg.
        </p>
        {notes.isError && <Alert>{notes.error.message}</Alert>}
        {sections.map((s) => {
          const value = draft[s.section] ?? s.text;
          return (
            <Field
              key={s.section}
              label={s.title}
              htmlFor={`note-${s.section}`}
              hint={
                value.length > maxNote
                  ? `Te lang: ${value.length} van de ${maxNote} tekens.`
                  : s.updated_at
                    ? `Laatst gewijzigd${s.updated_by ? ` door ${s.updated_by}` : ""} op ${formatWhen(s.updated_at)}.`
                    : undefined
              }
            >
              <Textarea
                id={`note-${s.section}`}
                rows={value ? 4 : 2}
                value={value}
                onChange={(e) => {
                  setSaved(false);
                  setDraft((d) => ({ ...d, [s.section]: e.target.value }));
                }}
              />
            </Field>
          );
        })}
        {save.isError && <Alert>Bewaren mislukt: {save.error.message}</Alert>}
        {saved && changed.length === 0 && <Alert kind="success">Bewaard; het draaiboek is meteen opnieuw geschreven.</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Sluiten
          </Button>
          <Button onClick={() => void submit()} disabled={changed.length === 0 || tooLong || save.isPending}>
            {save.isPending ? "Bewaart…" : changed.length > 1 ? `${changed.length} notities bewaren` : "Bewaren"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
