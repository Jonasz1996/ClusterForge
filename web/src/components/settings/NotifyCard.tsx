"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { ApiError } from "@/lib/api/client";
import { csvText, saveCsv } from "@/lib/csv";
import { useClusters } from "@/lib/inventory";
import { call } from "@/lib/replace";
import {
  useMuteNotify,
  useNotify,
  useNotifyNoise,
  useSetNotify,
  useTestNotify,
  type NotifyRules,
  type NotifySettings,
} from "@/lib/notify";

// Instellingen → Meldingen: wat er misgaat komt naar je telefoon (ntfy,
// Telegram …), ook als ClusterForge niet open staat.

type Kind = "ntfy" | "discord" | "slack" | "telegram" | "webhook";
type Row = {
  id?: string;
  kind: Kind;
  name: string;
  url: string;
  token: string;
  target?: string;
  // Backlog 18: wat naar dit kanaal gaat.
  min_level: "all" | "warning" | "critical";
  // Backlog 76: overzicht en herinneringen apart, auto volgt het niveau.
  digests: Choice;
  reminders: Choice;
  // Backlog 201: stille uren volgen of niet.
  quiet: "follow" | "off";
};
type Choice = "auto" | "always" | "never";
type Last = NonNullable<NotifySettings["channels"][number]["last"]>;

// LastLine toont de laatste aflevering naar een kanaal (backlog 92).
function LastLine({ last }: { last?: Last }) {
  if (!last) return null;
  const when = new Date(last.at).toLocaleString("nl-BE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const what = last.test ? "Laatste test" : "Laatste melding";
  return (
    <p
      className={`w-full text-xs ${last.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}
    >
      {what} {when}:{" "}
      {last.ok
        ? "aangekomen"
        : `mislukt (${last.error ?? "onbekende fout"})${(last.fails ?? 0) > 1 ? `, ${last.fails} keer na elkaar` : ""}`}
    </p>
  );
}

type Recent = NonNullable<NotifySettings["channels"][number]["recent"]>;

// RecentLine toont de laatste 5 afleveringen als bolletjes, nieuwste links
// (backlog 262), zodat je ziet of een kanaal af en toe hapert.
function RecentLine({ recent }: { recent?: Recent }) {
  if (!recent || recent.length < 2) return null;
  return (
    <p className="flex w-full items-center gap-1 text-xs text-slate-500">
      Laatste {recent.length}:
      {recent.map((d, i) => (
        <span
          key={i}
          title={`${new Date(d.at).toLocaleString("nl-BE")}: ${d.test ? "test" : d.event || "overzicht"}, ${d.ok ? "aangekomen" : "mislukt"}`}
          className={`inline-block h-2.5 w-2.5 rounded-full ${d.ok ? "bg-emerald-500" : "bg-red-500"}`}
        />
      ))}
    </p>
  );
}

const kinds: { k: Kind; label: string; url: string; token?: string }[] = [
  {
    k: "ntfy",
    label: "ntfy",
    url: "https://ntfy.sh/mijn-geheim-topic (of je eigen ntfy-server)",
    token: "Toegangstoken (optioneel)",
  },
  { k: "telegram", label: "Telegram", url: "Chat-id", token: "Bot-token" },
  { k: "discord", label: "Discord", url: "Webhook-URL van het kanaal" },
  { k: "slack", label: "Slack", url: "Incoming-webhook-URL" },
  {
    k: "webhook",
    label: "Eigen webhook (JSON)",
    url: "http(s)-adres",
    token: "Bearer-token (optioneel)",
  },
];

function errText(e: unknown) {
  return e instanceof ApiError ? e.message : "Er ging iets mis.";
}

const rowsOf = (n: NotifySettings): Row[] =>
  n.channels.map((c) => ({
    id: c.id,
    kind: c.kind,
    name: c.name,
    url: "",
    token: "",
    target: c.target,
    min_level: c.min_level ?? "all",
    digests: c.digests ?? "auto",
    reminders: c.reminders ?? "auto",
    quiet: c.quiet ?? "follow",
  }));

export function NotifyCard({ isAdmin }: { isAdmin: boolean }) {
  const q = useNotify();
  return (
    <Card title="Meldingen">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        ClusterForge stuurt zelf een melding als er een incident begint of erger
        wordt, als een taak of update mislukt, en elke ochtend om 9 uur als een
        certificaat binnen een week verloopt. Zo weet je het ook zonder de
        webinterface open te hebben.
      </p>
      {q.isError && <Alert>Kon de meldingen niet laden.</Alert>}
      {q.data && (
        <Form key={JSON.stringify(q.data)} n={q.data} isAdmin={isAdmin} />
      )}
      {q.data && <Noise isAdmin={isAdmin} />}
    </Card>
  );
}

function Form({ n, isAdmin }: { n: NotifySettings; isAdmin: boolean }) {
  const save = useSetNotify();
  const test = useTestNotify();
  // Backlog 37: dag- of weekoverzicht meteen sturen, na bevestiging.
  const now = useMutation({
    mutationFn: (kind: "daily" | "weekly") =>
      call<{ results: Record<string, string> }>("POST", "/notify/send-now", {
        kind,
      }).then((d) => d.results),
  });
  const sendNow = async (kind: "daily" | "weekly") => {
    const what =
      kind === "daily" ? "het dagoverzicht" : "de weekmelding (vorige week)";
    if (
      await askConfirm(
        `Nu ${what} sturen naar elk kanaal? Het geplande overzicht komt daarnaast gewoon.`,
        { confirmLabel: "Sturen" },
      )
    )
      now.mutate(kind);
  };
  const [rows, setRows] = useState<Row[]>(rowsOf(n));
  // Een test van daarnet, tot de pagina opnieuw laadt.
  const [tested, setTested] = useState<Record<string, Last>>({});
  const lastOf = (id?: string) =>
    id ? (tested[id] ?? n.channels.find((c) => c.id === id)?.last) : undefined;
  const [r, setR] = useState<NotifyRules>({
    ...n.rules,
    link:
      n.rules.link ||
      (typeof window !== "undefined" ? window.location.origin : ""),
  });
  const quiet = r.quiet_from !== r.quiet_to;
  const upd = (i: number, p: Partial<Row>) =>
    setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const submit = (fromCrowdsec = false) =>
    save.mutate({
      rules: r,
      from_crowdsec: fromCrowdsec,
      channels: rows.map((x) => ({
        id: x.id,
        kind: x.kind,
        name: x.name || undefined,
        url: x.url || undefined,
        token: x.token || undefined,
        min_level: x.min_level,
        digests: x.digests,
        reminders: x.reminders,
        quiet: x.quiet,
      })),
    });
  const check = (
    k:
      | "resolved"
      | "lab"
      | "failures"
      | "certificates"
      | "service_down"
      | "daily"
      | "weekly",
    label: string,
    hint: string,
  ) => (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        className="mt-1"
        checked={r[k] ?? (k !== "daily" && k !== "weekly")}
        disabled={!isAdmin}
        onChange={(e) => setR({ ...r, [k]: e.target.checked })}
      />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <div className="space-y-4 text-sm">
      {!n.available && (
        <Alert>
          De server heeft geen masterkey (CF_MASTER_KEY), dus hij kan kanalen
          niet bewaren.
        </Alert>
      )}
      <div className="space-y-2">
        <h3 className="font-medium">Kanalen</h3>
        <p className="text-xs text-slate-500">
          Adressen en tokens staan versleuteld en zijn hier niet meer te lezen;
          laat ze leeg om ze te houden.
        </p>
        {rows.map((x, i) => {
          const k = kinds.find((y) => y.k === x.kind)!;
          return (
            <div
              key={x.id ?? `nieuw-${i}`}
              className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 p-3 dark:border-slate-700"
            >
              <Field label="Soort" htmlFor={`nt-kind-${i}`}>
                <Select
                  id={`nt-kind-${i}`}
                  value={x.kind}
                  disabled={!isAdmin || Boolean(x.id)}
                  onChange={(e) => upd(i, { kind: e.target.value as Kind })}
                >
                  {kinds.map((y) => (
                    <option key={y.k} value={y.k}>
                      {y.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Naam" htmlFor={`nt-name-${i}`}>
                <Input
                  id={`nt-name-${i}`}
                  className="w-32"
                  value={x.name}
                  disabled={!isAdmin}
                  onChange={(e) => upd(i, { name: e.target.value })}
                />
              </Field>
              <Field
                label={x.kind === "telegram" ? "Chat-id" : "Adres"}
                htmlFor={`nt-url-${i}`}
              >
                <Input
                  id={`nt-url-${i}`}
                  className="w-full sm:w-72"
                  type="password"
                  autoComplete="off"
                  placeholder={x.target ? `ingesteld: ${x.target}` : k.url}
                  value={x.url}
                  disabled={!isAdmin}
                  onChange={(e) => upd(i, { url: e.target.value })}
                />
              </Field>
              {k.token && (
                <Field label={k.token} htmlFor={`nt-token-${i}`}>
                  <Input
                    id={`nt-token-${i}`}
                    className="w-full sm:w-48"
                    type="password"
                    autoComplete="off"
                    placeholder={x.id ? "leeg = houden" : ""}
                    value={x.token}
                    disabled={!isAdmin}
                    onChange={(e) => upd(i, { token: e.target.value })}
                  />
                </Field>
              )}
              <Field label="Wat" htmlFor={`nt-level-${i}`}>
                <Select
                  id={`nt-level-${i}`}
                  className="w-full sm:w-44"
                  value={x.min_level}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    upd(i, { min_level: e.target.value as Row["min_level"] })
                  }
                >
                  <option value="all">Alles</option>
                  <option value="warning">Vanaf waarschuwing</option>
                  <option value="critical">Alleen kritiek</option>
                </Select>
              </Field>
              <Field label="Dag- en weekoverzicht" htmlFor={`nt-dig-${i}`}>
                <Select
                  id={`nt-dig-${i}`}
                  className="w-full sm:w-40"
                  value={x.digests}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    upd(i, { digests: e.target.value as Choice })
                  }
                >
                  <option value="auto">Volgens &quot;Wat&quot;</option>
                  <option value="always">Altijd</option>
                  <option value="never">Nooit</option>
                </Select>
              </Field>
              <Field label="Herinneringen" htmlFor={`nt-rem-${i}`}>
                <Select
                  id={`nt-rem-${i}`}
                  className="w-full sm:w-40"
                  value={x.reminders}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    upd(i, { reminders: e.target.value as Choice })
                  }
                >
                  <option value="auto">Volgens &quot;Wat&quot;</option>
                  <option value="always">Altijd</option>
                  <option value="never">Nooit</option>
                </Select>
              </Field>
              {quiet && (
                <Field label="Stille uren" htmlFor={`nt-quiet-${i}`}>
                  <Select
                    id={`nt-quiet-${i}`}
                    className="w-full sm:w-40"
                    value={x.quiet}
                    disabled={!isAdmin}
                    onChange={(e) =>
                      upd(i, { quiet: e.target.value as Row["quiet"] })
                    }
                  >
                    <option value="follow">Volgen</option>
                    <option value="off">Ook dan alles</option>
                  </Select>
                </Field>
              )}
              {isAdmin && x.id && (
                <Button
                  variant="secondary"
                  disabled={test.isPending}
                  title="Stuurt een testmelding naar alleen dit kanaal, zoals het bewaard is"
                  onClick={() =>
                    test.mutate(x.id, {
                      onSuccess: (res) => {
                        const err = Object.values(res)[0] ?? "";
                        setTested({
                          ...tested,
                          [x.id!]: {
                            at: new Date().toISOString(),
                            ok: err === "",
                            error: err || undefined,
                            test: true,
                          },
                        });
                      },
                    })
                  }
                >
                  Test
                </Button>
              )}
              {isAdmin && (
                <Button
                  variant="ghost"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  Weghalen
                </Button>
              )}
              <LastLine last={lastOf(x.id)} />
              <RecentLine
                recent={n.channels.find((c) => c.id === x.id)?.recent}
              />
            </div>
          );
        })}
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                setRows([
                  ...rows,
                  {
                    kind: "ntfy",
                    name: "",
                    url: "",
                    token: "",
                    min_level: "all",
                    digests: "auto",
                    reminders: "auto",
                    quiet: "follow",
                  },
                ])
              }
            >
              Kanaal toevoegen
            </Button>
            {n.crowdsec_channels > 0 &&
              !rows.some((x) => x.id?.startsWith("cs-")) && (
                <Button
                  variant="secondary"
                  disabled={save.isPending}
                  onClick={() => submit(true)}
                >
                  Kanalen van CrowdSec overnemen ({n.crowdsec_channels})
                </Button>
              )}
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <h3 className="font-medium">Wanneer</h3>
        <Field
          label="Incidenten"
          htmlFor="nt-inc"
          hint="Een incident is een storing die ClusterForge zelf ziet: cluster of node plat, dienst gefaald, test mislukt."
        >
          <Select
            id="nt-inc"
            value={r.incidents}
            disabled={!isAdmin}
            onChange={(e) =>
              setR({
                ...r,
                incidents: e.target.value as NotifyRules["incidents"],
              })
            }
          >
            <option value="critical">Alleen kritiek</option>
            <option value="high">Hoog en kritiek</option>
            <option value="all">Alle incidenten</option>
            <option value="off">Geen</option>
          </Select>
        </Field>
        {check(
          "resolved",
          "Ook als een incident opgelost is",
          "Zo weet je dat je niets meer hoeft te doen.",
        )}
        {check(
          "lab",
          "Ook incidenten in labclusters",
          "Standaard alleen test en prod.",
        )}
        {check(
          "failures",
          "Mislukte taken en acties",
          "Een uitrol, bijwerken, agentupdate, dump, GitOps-wijziging of onderhoud die mislukt.",
        )}
        {check(
          "service_down",
          "Dienst plat",
          "Kritiek, ook in de stille uren: een cluster ligt plat, of een VM of container die bij het opstarten hoort te starten staat al een kwartier uit, of een Authentik-outpost meldt zich 10 minuten niet. En een melding als het weer werkt.",
        )}
        {check(
          "certificates",
          "Certificaten die bijna verlopen",
          "Elke ochtend om 9 uur, alleen als er een binnen een week verloopt (zie Certificaten).",
        )}
        {check(
          "daily",
          "Dagoverzicht om 8 uur",
          "Eén melding per ochtend: wat nu plat ligt, uitval en mislukte taken van de voorbije 24 uur, en de eerste vijf regels van Wat moet ik doen. Gaat niet naar kanalen met Alleen kritiek.",
        )}
        {check(
          "weekly",
          "Weekrapport op maandag om 8 uur",
          "Uptime, updates, back-ups en schijven van de voorbije week in het kort (en wat vol loopt of nieuw is in de beveiliging), met de link naar het afdrukbare rapport (vul hieronder het adres van ClusterForge in). Gaat niet naar kanalen met Alleen kritiek.",
        )}
        <Field label="Herinnering als iets rood blijft" htmlFor="nt-remind">
          <Select
            id="nt-remind"
            value={String(r.remind_red ?? 0)}
            disabled={!isAdmin}
            onChange={(e) => setR({ ...r, remind_red: Number(e.target.value) })}
          >
            <option value="0">Geen</option>
            <option value="2">Na 2 uur</option>
            <option value="4">Na 4 uur</option>
            <option value="8">Na 8 uur</option>
            <option value="24">Na een dag</option>
          </Select>
          <span className="mt-1 block text-xs text-slate-500">
            Staat een rode regel van Wat moet ik doen zo lang onafgebroken open,
            dan komt er één herinnering (waarschuwing). Wat je wegzet, telt
            niet.
          </span>
          {!!r.remind_red && (
            <label className="mt-2 flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={!!r.remind_repeat}
                disabled={!isAdmin}
                onChange={(e) =>
                  setR({ ...r, remind_repeat: e.target.checked })
                }
              />
              <span className="text-xs">
                Elke 24 uur opnieuw zolang de regel rood blijft
              </span>
            </label>
          )}
        </Field>
        <Field label="Zabbix-problemen op nodes" htmlFor="nt-zbx">
          <Select
            id="nt-zbx"
            value={String(r.zabbix_from ?? 0)}
            disabled={!isAdmin}
            onChange={(e) =>
              setR({ ...r, zabbix_from: Number(e.target.value) })
            }
          >
            <option value="0">Geen</option>
            <option value="5">Alleen ramp</option>
            <option value="4">Hoog en ramp</option>
            <option value="3">Vanaf gemiddeld</option>
          </Select>
          <span className="mt-1 block text-xs text-slate-500">
            Eén melding per probleem op een ClusterForge-node, en met &quot;Ook
            als … opgelost&quot; een als het opgelost is. Labclusters alleen met
            de keuze hierboven.
          </span>
        </Field>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={quiet}
            disabled={!isAdmin}
            onChange={(e) =>
              setR({
                ...r,
                quiet_from: e.target.checked ? 22 : 0,
                quiet_to: e.target.checked ? 7 : 0,
              })
            }
          />
          <span>
            <span className="font-medium">Stille uren</span>
            <span className="block text-xs text-slate-500">
              Dan komt alleen wat kritiek is, behalve op een kanaal met Dan komt
              alleen wat kritiek is.quot;Ook dan alles Dan komt alleen wat
              kritiek is.quot;.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={r.bundle !== "off"}
            disabled={!isAdmin}
            onChange={(e) =>
              setR({ ...r, bundle: e.target.checked ? "on" : "off" })
            }
          />
          <span>
            <span className="font-medium">Bundelen als het druk is</span>
            <span className="block text-xs text-slate-500">
              Komen er in één ronde meer dan 3 meldingen naar hetzelfde kanaal,
              dan komt er één bericht met alle titels. Kritieke meldingen komen
              altijd apart en eerst, met 🔴 ervoor. Dezelfde melding binnen het
              uur komt niet nog eens.
            </span>
          </span>
        </label>
        {quiet && (
          <div className="flex flex-wrap items-center gap-2 pl-6">
            van
            <Input
              type="number"
              min={0}
              max={23}
              className="w-20"
              value={r.quiet_from}
              disabled={!isAdmin}
              onChange={(e) =>
                setR({
                  ...r,
                  quiet_from: Math.min(
                    23,
                    Math.max(0, Math.round(Number(e.target.value) || 0)),
                  ),
                })
              }
              aria-label="Stil vanaf"
            />
            tot
            <Input
              type="number"
              min={0}
              max={23}
              className="w-20"
              value={r.quiet_to}
              disabled={!isAdmin}
              onChange={(e) =>
                setR({
                  ...r,
                  quiet_to: Math.min(
                    23,
                    Math.max(0, Math.round(Number(e.target.value) || 0)),
                  ),
                })
              }
              aria-label="Stil tot"
            />
            uur
          </div>
        )}
        <Field
          label="Adres van ClusterForge"
          htmlFor="nt-link"
          hint="Voor de link in een melding, die meteen het incident of de taak opent. Leeg is zonder link."
        >
          <Input
            id="nt-link"
            value={r.link}
            disabled={!isAdmin}
            onChange={(e) => setR({ ...r, link: e.target.value })}
            placeholder="https://clusterforge.voorbeeld.be"
          />
        </Field>
      </div>

      {save.isError && <Alert>{errText(save.error)}</Alert>}
      {save.isSuccess && <Alert kind="success">Bewaard.</Alert>}
      {test.isError && <Alert>{errText(test.error)}</Alert>}
      {test.data && (
        <Alert
          kind={Object.values(test.data).every((v) => !v) ? "success" : "error"}
        >
          {Object.entries(test.data).map(([name, e]) => (
            <span key={name} className="block">
              {name}: {e || "aangekomen"}
            </span>
          ))}
        </Alert>
      )}
      {now.isError && <Alert>{errText(now.error)}</Alert>}
      {now.data && (
        <Alert
          kind={
            Object.values(now.data).every(
              (v) => !v || v === "slaat dit niveau over",
            )
              ? "success"
              : "error"
          }
        >
          {Object.entries(now.data).map(([name, e]) => (
            <span key={name} className="block">
              {name}: {e || "aangekomen"}
            </span>
          ))}
        </Alert>
      )}
      {isAdmin && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={save.isPending} onClick={() => submit()}>
            Bewaren
          </Button>
          <Button
            variant="secondary"
            disabled={test.isPending || n.channels.length === 0}
            onClick={() => test.mutate(undefined)}
          >
            Testmelding sturen
          </Button>
          <Button
            variant="secondary"
            disabled={now.isPending || n.channels.length === 0}
            onClick={() => void sendNow("daily")}
          >
            Dagoverzicht nu sturen…
          </Button>
          <Button
            variant="secondary"
            disabled={now.isPending || n.channels.length === 0}
            onClick={() => void sendNow("weekly")}
          >
            Weekmelding nu sturen…
          </Button>
        </div>
      )}
    </div>
  );
}

// Jonas 1/12, punt 3: wat de meldingen van de laatste week deden, en welke
// soorten het luidst waren. Een soort dempen kan, met bevestiging; kritieke
// meldingen komen dan toch.
const outcomeLabel: Record<string, string> = {
  sent: "los gestuurd",
  bundled: "gebundeld",
  repeat: "herhaling binnen het uur",
  muted: "gedempt",
  limited: "boven 30 per uur",
  quiet: "stille uren",
};

type NoiseData = NonNullable<ReturnType<typeof useNotifyNoise>["data"]>;

// noiseCsv: per soort één regel, en daaronder een regel per luidste titel
// (backlog 264). Tijden in UTC.
function noiseCsv(d: NoiseData) {
  const rows: (string | number | boolean | undefined)[][] = [];
  for (const s of d.sources) {
    rows.push([
      s.event,
      s.label,
      "",
      s.total,
      s.sent,
      s.bundled,
      s.held,
      s.critical,
      s.muted,
      s.last,
    ]);
    for (const t of s.titles ?? []) {
      rows.push([
        s.event,
        s.label,
        t.title,
        t.count,
        "",
        "",
        "",
        "",
        "",
        t.last,
      ]);
    }
  }
  return csvText(
    [
      "event",
      "label",
      "title",
      "total",
      "sent",
      "bundled",
      "held",
      "critical",
      "muted",
      "last",
    ],
    rows,
  );
}

function Noise({ isAdmin }: { isAdmin: boolean }) {
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const clusters = useClusters().data ?? [];
  const [muteCluster, setMuteCluster] = useState("");
  const q = useNotifyNoise(days);
  const mute = useMuteNotify();
  // Backlog 199: voor altijd, of maar voor een tijd.
  const [hours, setHours] = useState<0 | 24 | 168>(24);
  const forWhat =
    hours === 0 ? "voorgoed" : hours === 24 ? "voor 24 uur" : "voor 7 dagen";
  const set = async (event: string, label: string, on: boolean) => {
    const ok = await askConfirm(
      on
        ? `"${label}" ${forWhat} dempen? Zo'n melding komt dan niet, behalve als ze kritiek is. Je kunt het hier weer aanzetten.`
        : `"${label}" weer melden?`,
      { confirmLabel: on ? "Dempen" : "Weer melden" },
    );
    if (ok) mute.mutate({ event, mute: on, hours: on ? hours : 0 });
  };
  if (!q.data) return null;
  const d = q.data;
  const total = Object.values(d.outcomes).reduce((a, b) => a + b, 0);
  return (
    <div className="mt-6 space-y-2 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-medium">Ruis</h3>
        <Select
          className="w-40"
          value={String(days)}
          onChange={(e) => setDays(Number(e.target.value) as 1 | 7 | 30)}
          aria-label="Periode van de ruis"
        >
          <option value="1">laatste 24 uur</option>
          <option value="7">laatste 7 dagen</option>
          <option value="30">laatste 30 dagen</option>
        </Select>
        {/* Backlog 264: de ruis als CSV, per soort en per titel. */}
        <Button
          variant="ghost"
          disabled={d.sources.length === 0}
          onClick={() => saveCsv(`ruis-${days}d.csv`, noiseCsv(d))}
        >
          CSV
        </Button>
      </div>
      {total === 0 ? (
        <p className="text-xs text-slate-500">Nog geen meldingen.</p>
      ) : (
        <p className="text-xs text-slate-500">
          {total} meldingen:{" "}
          {Object.entries(d.outcomes)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => `${v} ${outcomeLabel[k] ?? k}`)
            .join(", ")}
          .
        </p>
      )}
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2">
            Dempen
            <Select
              className="w-36"
              value={String(hours)}
              onChange={(e) => setHours(Number(e.target.value) as 0 | 24 | 168)}
              aria-label="Hoe lang dempen"
            >
              <option value="24">voor 24 uur</option>
              <option value="168">voor 7 dagen</option>
              <option value="0">voor altijd</option>
            </Select>
          </label>
          {/* Backlog 236: een heel cluster dempen, bv. tijdens onderhoud. */}
          {clusters.length > 0 && (
            <>
              <Select
                className="w-44"
                value={muteCluster}
                onChange={(e) => setMuteCluster(e.target.value)}
                aria-label="Cluster om te dempen"
              >
                <option value="">Cluster kiezen…</option>
                {clusters
                  .filter(
                    (c) => !d.muted.some((m) => m.event === `cluster:${c.id}`),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
              <Button
                variant="secondary"
                disabled={!muteCluster || mute.isPending}
                onClick={() => {
                  const c = clusters.find((x) => x.id === muteCluster);
                  if (!c) return;
                  void set(`cluster:${c.id}`, `Cluster ${c.name}`, true);
                  setMuteCluster("");
                }}
              >
                Cluster dempen…
              </Button>
            </>
          )}
        </div>
      )}
      {d.sources.length > 0 && (
        <table className="w-full text-left text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1">Soort</th>
              <th className="py-1 text-right">Totaal</th>
              <th className="py-1 text-right">Los</th>
              <th className="py-1 text-right">Gebundeld</th>
              <th className="py-1 text-right">Tegengehouden</th>
              <th className="py-1 text-right">Kritiek</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {d.sources.slice(0, 10).map((s) => (
              <tr
                key={s.event}
                className="border-t border-slate-100 dark:border-slate-800"
              >
                <td className="py-1">
                  {s.label}
                  {/* Backlog 237: naar de gebeurtenissen achter de cijfers. */}
                  {s.event.includes(".") && (
                    <Link
                      href={`/logboek?q=${encodeURIComponent(s.event)}`}
                      className="ml-2 text-brand-700 underline dark:text-brand-300"
                    >
                      logboek
                    </Link>
                  )}
                  {/* Backlog 219: de luidste titels, zodat je ziet wat je
                      zou dempen. */}
                  {(s.titles?.length ?? 0) > 1 ? (
                    <details className="text-slate-500">
                      <summary className="cursor-pointer">
                        {s.titles?.length} titels, de luidste eerst
                      </summary>
                      <ul className="ml-4 list-disc">
                        {s.titles?.map((t) => (
                          <li key={t.title}>
                            {t.title} ({t.count}×, laatst{" "}
                            {new Date(t.last).toLocaleString("nl-BE", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                            ){/* Backlog 221: alleen deze titel dempen. */}
                            {isAdmin && s.mutable && !s.muted && (
                              <button
                                type="button"
                                className="ml-2 text-brand-700 underline dark:text-brand-300"
                                disabled={mute.isPending}
                                onClick={() =>
                                  void set(
                                    `${s.event}|${t.title}`,
                                    `${s.label}: ${t.title}`,
                                    true,
                                  )
                                }
                              >
                                alleen deze dempen…
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    s.example && (
                      <span className="block text-slate-500">{s.example}</span>
                    )
                  )}
                </td>
                <td className="py-1 text-right">{s.total}</td>
                <td className="py-1 text-right">{s.sent}</td>
                <td className="py-1 text-right">{s.bundled}</td>
                <td className="py-1 text-right">{s.held}</td>
                <td className="py-1 text-right">{s.critical}</td>
                <td className="py-1 text-right">
                  {isAdmin && s.mutable && !s.muted && (
                    <Button
                      variant="secondary"
                      disabled={mute.isPending}
                      onClick={() => void set(s.event, s.label, true)}
                    >
                      Dempen…
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d.muted.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-xs font-medium">Gedempt</h4>
          {d.muted.map((s) => (
            <div key={s.event} className="flex items-center gap-2 text-xs">
              <span className="flex-1">
                {s.label} ({s.held} tegengehouden
                {s.until
                  ? `, tot ${new Date(s.until).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" })}`
                  : ", voor altijd"}
                {s.since &&
                  `, sinds ${new Date(s.since).toLocaleDateString("nl-BE")}`}
                )
              </span>
              {isAdmin && (
                <Button
                  variant="secondary"
                  disabled={mute.isPending}
                  onClick={() => void set(s.event, s.label, false)}
                >
                  Weer melden…
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      {mute.isError && <Alert>{errText(mute.error)}</Alert>}
    </div>
  );
}
