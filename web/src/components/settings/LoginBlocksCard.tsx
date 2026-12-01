"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { askConfirm } from "@/components/Confirm";
import { toast } from "@/components/Toast";
import { Alert, Button, Card } from "@/components/ui";
import { call } from "@/lib/replace";

// Backlog 29: lopende blokkades van inloggen met wachtwoord, met de hand op
// te heffen. Ze staan in de database (backlog 25), dus een herstart heft
// ze niet op.

type Block = { key: string; by_ip: boolean; until: string };
const key = ["auth", "login-blocks"];

export function LoginBlocksCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: key, queryFn: () => call<{ blocks: Block[] }>("GET", "/auth/login-blocks"), refetchInterval: 30_000 });
  const lift = useMutation({
    mutationFn: (b: Block) => call<{ blocks: Block[] }>("POST", "/auth/login-blocks/unblock", { key: b.key, by_ip: b.by_ip }),
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      void qc.invalidateQueries({ queryKey: ["attention"] });
      toast("Blokkade opgeheven.");
    },
  });
  const ask = async (b: Block) => {
    const what = b.by_ip ? `het adres ${b.key}` : `de gebruiker ${b.key}`;
    const ok = await askConfirm(
      `De blokkade voor ${what} opheffen? De mislukte pogingen worden vergeten; dit komt in het logboek. Doe het alleen als je weet dat het een vergissing was.`,
      { confirmLabel: "Opheffen" },
    );
    if (ok) lift.mutate(b);
  };
  const blocks = q.data?.blocks ?? [];
  return (
    <Card title="Login-blokkades">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Na 10 mislukte pogingen voor een naam (15 minuten) of 30 vanaf een adres (een uur) is inloggen met wachtwoord geblokkeerd. Inloggen via
        Authentik blijft werken.
      </p>
      {q.isError && <Alert>Kon de blokkades niet laden.</Alert>}
      {lift.isError && <Alert>{lift.error instanceof Error ? lift.error.message : "Opheffen mislukte."}</Alert>}
      {q.data && blocks.length === 0 && <p className="text-sm text-slate-500">Nu geen blokkades.</p>}
      {blocks.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {blocks.map((b) => (
            <li key={`${b.by_ip}:${b.key}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {b.by_ip ? "Adres " : "Gebruiker "}
                <span className="font-mono">{b.key}</span>
                <span className="ml-2 text-xs text-slate-500">tot {new Date(b.until).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" })}</span>
              </span>
              <Button variant="secondary" disabled={lift.isPending} onClick={() => void ask(b)}>
                Opheffen…
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
