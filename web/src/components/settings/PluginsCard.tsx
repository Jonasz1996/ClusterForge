"use client";

import Link from "next/link";
import { askConfirm } from "@/components/Confirm";
import { toast } from "@/components/Toast";
import { Alert, Badge, Button, Card } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { useTOr } from "@/lib/i18n";
import { usePlugins, useSetPlugin, type Plugin } from "@/lib/plugins";

// PluginsCard (6/12): elke functie buiten de kern zet je hier aan of uit.
// Uit betekent: geen achtergrondtaken, geen API, geen pagina's in het menu.
// De gegevens blijven bewaard, zodat aanzetten verdergaat waar het was.
export function PluginsCard({ isAdmin }: { isAdmin: boolean }) {
  const q = usePlugins();
  const set = useSetPlugin();
  const names = new Map((q.data ?? []).map((p) => [p.key, p.name]));
  // Naam en uitleg in de taal van de gebruiker waar er een vertaling is
  // (sleutels plugin.<key>.name/description); anders de tekst van de server.
  const tOr = useTOr();

  async function toggle(p: Plugin) {
    const on = !p.enabled;
    const msg = on
      ? `${p.name} aanzetten? De achtergrondtaken starten en de pagina's komen terug in het menu.`
      : `${p.name} uitzetten? De achtergrondtaken stoppen en de pagina's verdwijnen uit het menu. De gegevens blijven bewaard.`;
    if (!(await askConfirm(msg, { confirmLabel: on ? "Aanzetten" : "Uitzetten" }))) return;
    set.mutate(
      { key: p.key, enabled: on },
      {
        onSuccess: () => toast(on ? `${p.name} staat aan.` : `${p.name} staat uit.`),
        onError: (e) => toast(e instanceof ApiError ? e.message : "Opslaan mislukt.", "error"),
      },
    );
  }

  return (
    <Card title="Plugins">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        Functies buiten de kern van ClusterForge. Staat een plugin uit, dan draait er niets van en staat hij niet in het menu. De gegevens blijven
        bewaard.
      </p>
      {q.isError && <Alert>Kon de plugins niet laden.</Alert>}
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {(q.data ?? []).map((p) => (
          <li key={p.key} className="flex items-start justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                {p.web[0] && p.enabled ? (
                  <Link href={p.web[0]} className="hover:underline">
                    {tOr(`plugin.${p.key}.name`, p.name)}
                  </Link>
                ) : (
                  tOr(`plugin.${p.key}.name`, p.name)
                )}
                {p.enabled ? <Badge tone="green">aan</Badge> : <Badge>uit</Badge>}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{tOr(`plugin.${p.key}.description`, p.description)}</p>
              {(p.requires.length > 0 || p.containers.length > 0) && (
                <p className="text-xs text-slate-500">
                  {p.requires.length > 0 && <>Heeft nodig: {p.requires.map((k) => names.get(k) ?? k).join(", ")}. </>}
                  {p.containers.length > 0 && <>Eigen container: {p.containers.join(", ")}.</>}
                </p>
              )}
            </div>
            {isAdmin && (
              <Button variant="secondary" disabled={set.isPending} onClick={() => void toggle(p)}>
                {p.enabled ? "Uitzetten" : "Aanzetten"}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// PluginOffNotice staat op een pagina van een plugin die uit staat.
export function PluginOffNotice({ name }: { name: string }) {
  return (
    <Alert kind="info">
      De plugin {name} staat uit. Zet hem aan in{" "}
      <Link href="/instellingen#plugins" className="underline">
        Instellingen → Plugins
      </Link>
      .
    </Alert>
  );
}
