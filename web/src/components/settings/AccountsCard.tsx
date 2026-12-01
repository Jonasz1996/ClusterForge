"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { askConfirm } from "@/components/Confirm";
import { toast } from "@/components/Toast";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { useMe } from "@/lib/auth";

const accountsKey = ["auth", "oidc", "accounts"] as const;

// AccountsCard (backlog 293): welke accounts 2FA hebben en aan Authentik
// gekoppeld zijn. De beheerder ontkoppelt een ander account met zijn eigen
// wachtwoord; het lokale wachtwoord en de 2FA van dat account blijven.
export function AccountsCard() {
  const qc = useQueryClient();
  const me = useMe().data;
  const isAdmin = me?.user.role === "admin";
  const q = useQuery({
    queryKey: accountsKey,
    enabled: isAdmin,
    queryFn: async () => unwrap(await api.GET("/auth/oidc/accounts")).items,
  });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [now] = useState(() => Date.now());
  const unlink = useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await api.POST("/auth/oidc/accounts/{userId}/unlink", {
          params: { path: { userId: id } },
          body: { password },
        }),
      ),
    onSuccess: () => {
      setPassword("");
      void qc.invalidateQueries({ queryKey: accountsKey });
      toast("Ontkoppeld van Authentik; de sessies van dat account zijn afgemeld.");
    },
  });
  // Backlog 313: een ander account uitschakelen of weer inschakelen.
  const toggle = useMutation({
    mutationFn: async (v: { id: string; disabled: boolean }) =>
      unwrap(
        await api.PUT("/auth/accounts/{userId}/disabled", {
          params: { path: { userId: v.id } },
          body: {
            disabled: v.disabled,
            password: password || undefined,
            totp_code: code || undefined,
          },
        }),
      ),
    onSuccess: (_d, v) => {
      setPassword("");
      setCode("");
      void qc.invalidateQueries({ queryKey: accountsKey });
      toast(v.disabled ? "Account uitgeschakeld; de sessies zijn afgemeld." : "Account weer ingeschakeld.");
    },
  });
  // Backlog 347: de sessies van een ander account; één afmelden zonder het
  // account uit te schakelen.
  const [sessFor, setSessFor] = useState<{ id: string; username: string } | null>(null);
  const sessions = useQuery({
    queryKey: ["auth", "accounts", sessFor?.id, "sessions"],
    enabled: sessFor !== null,
    queryFn: async () =>
      unwrap(await api.GET("/auth/accounts/{userId}/sessions", { params: { path: { userId: sessFor?.id ?? "" } } })).items,
  });
  const endSession = useMutation({
    mutationFn: async (v: { userId: string; id: string }) =>
      unwrap(
        await api.POST("/auth/accounts/{userId}/sessions/{id}/end", {
          params: { path: { userId: v.userId, id: v.id } },
          body: { password: password || undefined, totp_code: code || undefined },
        }),
      ),
    onSuccess: () => {
      setPassword("");
      setCode("");
      void sessions.refetch();
      toast("Sessie afgemeld; het account blijft werken.");
    },
  });
  // Backlog 346: een notitie per account (wie, waarvoor, waar het wachtwoord ligt).
  const setNote = useMutation({
    mutationFn: async (v: { id: string; note: string }) =>
      unwrap(
        await api.PUT("/auth/accounts/{userId}/note", {
          params: { path: { userId: v.id } },
          body: { note: v.note },
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: accountsKey });
      toast("Notitie bewaard.");
    },
  });
  // Backlog 326: de rol van een ander account wijzigen.
  const setRole = useMutation({
    mutationFn: async (v: { id: string; role: "admin" | "viewer" }) =>
      unwrap(
        await api.PUT("/auth/accounts/{userId}/role", {
          params: { path: { userId: v.id } },
          body: {
            role: v.role,
            password: password || undefined,
            totp_code: code || undefined,
          },
        }),
      ),
    onSuccess: (_d, v) => {
      setPassword("");
      setCode("");
      void qc.invalidateQueries({ queryKey: accountsKey });
      toast(v.role === "admin" ? "Rol gewijzigd naar beheerder." : "Rol gewijzigd naar kijker (alleen-lezen).");
    },
  });
  // Backlog 327: break-glass, de lokale noodweg als Authentik plat ligt.
  const setBreakGlass = useMutation({
    mutationFn: async (v: { id: string; on: boolean }) =>
      unwrap(
        await api.PUT("/auth/accounts/{userId}/break-glass", {
          params: { path: { userId: v.id } },
          body: {
            break_glass: v.on,
            password: password || undefined,
            totp_code: code || undefined,
          },
        }),
      ),
    onSuccess: (_d, v) => {
      setPassword("");
      setCode("");
      void qc.invalidateQueries({ queryKey: accountsKey });
      toast(v.on ? "Dit account is nu het break-glass-account." : "Break-glass weggehaald.");
    },
  });
  // Backlog 329: een ander account herstellen (zoals de CLI-reset).
  const [reset, setReset] = useState<{
    username: string;
    temp_password: string;
    expires_at: string;
  } | null>(null);
  const doReset = useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await api.POST("/auth/accounts/{userId}/reset", {
          params: { path: { userId: id } },
          body: {
            password: password || undefined,
            totp_code: code || undefined,
          },
        }),
      ),
    onSuccess: (d) => {
      setPassword("");
      setCode("");
      setReset(d);
      void qc.invalidateQueries({ queryKey: accountsKey });
    },
  });
  // Backlog 325: een lokale gebruiker aanmaken met een tijdelijk wachtwoord.
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "viewer">("viewer");
  const [created, setCreated] = useState<{
    username: string;
    temp_password: string;
    expires_at: string;
  } | null>(null);
  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST("/auth/accounts", {
          body: {
            username: newName.trim(),
            role: newRole,
            password: password || undefined,
            totp_code: code || undefined,
          },
        }),
      ),
    onSuccess: (d) => {
      setPassword("");
      setCode("");
      setNewName("");
      setCreated(d);
      void qc.invalidateQueries({ queryKey: accountsKey });
    },
  });
  const errOf = (e: unknown) => (e instanceof ApiError ? e.message : null);
  const err =
    errOf(unlink.error) ??
    errOf(toggle.error) ??
    errOf(create.error) ??
    errOf(setRole.error) ??
    errOf(setBreakGlass.error) ??
    errOf(doReset.error);
  const confirmed = !!password || !!code;
  const rows = q.data ?? [];
  const linked = rows.filter((a) => a.authentik_linked).length;
  // Backlog 345: met Authentik aan, wie nog te koppelen is (break-glass
  // blijft altijd lokaal en telt niet).
  const sso = useQuery({
    queryKey: ["auth", "oidc"],
    queryFn: async () => unwrap(await api.GET("/auth/oidc")),
    staleTime: 60_000,
  });
  const teKoppelen = sso.data?.enabled
    ? rows.filter((a) => !a.disabled && !a.break_glass && !a.authentik_linked).map((a) => a.username)
    : [];
  const zonder2fa = rows.filter((a) => !a.disabled && !a.totp_enabled).length;
  // Backlog 302: accounts die al 90 dagen (of nooit) aanmeldden.
  const oud = rows.filter((a) => !a.disabled && (!a.last_login_at || now - new Date(a.last_login_at).getTime() > 90 * 86_400_000)).length;

  // Backlog 348: een kijker ziet uitleg in plaats van "laden mislukte".
  if (me && !isAdmin) {
    return (
      <Card title="Accounts">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Alleen een beheerder maakt accounts aan en wijzigt rollen, break-glass en herstel. Je bent aangemeld als kijker (alleen-lezen). Je
          eigen wachtwoord, 2FA, Authentik-koppeling en sessies staan op deze pagina bij je eigen account. Meer rechten nodig? Vraag het aan
          een beheerder.
        </p>
      </Card>
    );
  }
  return (
    <Card title="Accounts">
      <div className="space-y-3 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Elk account meldt altijd lokaal aan met gebruikersnaam, wachtwoord en code. Een koppeling met Authentik is een extra weg, die de
          gebruiker zelf legt bij Authentik koppelen.
          {rows.length > 0 && ` ${linked} van ${rows.length} gekoppeld; ${zonder2fa} actief zonder 2FA.`}
          {oud > 0 && ` ${oud} actief zonder login in 90 dagen: kijk of ze nog nodig zijn.`}
        </p>
        {teKoppelen.length > 0 && (
          <Alert kind="info">
            Overstap naar Authentik: nog te koppelen ({teKoppelen.length}): {teKoppelen.join(", ")}. Elke gebruiker doet dat zelf bij
            Instellingen → Authentik koppelen, lokaal aangemeld.
          </Alert>
        )}
        {q.isError && <Alert>De accounts laden mislukte.</Alert>}
        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Gebruiker</th>
                  <th className="py-1 pr-3 font-medium">Rol</th>
                  <th className="py-1 pr-3 font-medium">2FA</th>
                  <th className="py-1 pr-3 font-medium">Authentik</th>
                  <th className="py-1 pr-3 font-medium">Laatst aangemeld</th>
                  <th className="py-1" />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3">
                      {a.username}
                      {a.break_glass && (
                        <span className="ml-1 rounded bg-red-100 px-1 text-xs text-red-800 dark:bg-red-900/40 dark:text-red-200">
                          break-glass
                        </span>
                      )}
                      {a.disabled && <span className="ml-1 text-xs text-slate-500">(uitgeschakeld)</span>}
                      {a.note && <span className="block max-w-xs whitespace-pre-line text-xs text-slate-500">{a.note}</span>}
                    </td>
                    <td className="py-1.5 pr-3">{a.role === "admin" ? "beheerder" : "kijker"}</td>
                    <td className="py-1.5 pr-3">
                      {a.totp_enabled ? "ja" : <span className="text-amber-700 dark:text-amber-300">nee</span>}
                    </td>
                    <td className="py-1.5 pr-3">{a.authentik_linked ? "gekoppeld" : "—"}</td>
                    <td className="py-1.5 pr-3">
                      {a.temp_password_expires_at && (
                        <span
                          className={
                            new Date(a.temp_password_expires_at).getTime() < now
                              ? "block text-xs text-red-700 dark:text-red-300"
                              : "block text-xs text-amber-700 dark:text-amber-300"
                          }
                        >
                          {new Date(a.temp_password_expires_at).getTime() < now
                            ? "tijdelijk wachtwoord verlopen: Herstellen…"
                            : `wacht op eerste login (tot ${new Date(a.temp_password_expires_at).toLocaleString("nl-BE")})`}
                        </span>
                      )}
                      {a.last_login_at ? (
                        <span title={new Date(a.last_login_at).toLocaleString("nl-BE")}>
                          {new Date(a.last_login_at).toLocaleDateString("nl-BE")}
                          {a.last_login_method === "oidc" ? " (Authentik)" : ""}
                        </span>
                      ) : (
                        <span className="text-slate-500">nooit</span>
                      )}
                    </td>
                    <td className="space-x-2 whitespace-nowrap py-1.5 text-right">
                      {me?.user.role === "admin" && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={setNote.isPending}
                          onClick={() => {
                            const v = window.prompt(
                              `Notitie bij ${a.username} (wie, waarvoor, waar het wachtwoord ligt; max. 500 tekens):`,
                              a.note,
                            );
                            if (v !== null && v.trim() !== a.note) setNote.mutate({ id: a.id, note: v });
                          }}
                        >
                          Notitie…
                        </Button>
                      )}
                      {me?.user.role === "admin" && a.id !== me.user.id && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setSessFor(sessFor?.id === a.id ? null : { id: a.id, username: a.username })}
                        >
                          {sessFor?.id === a.id ? "Sessies verbergen" : "Sessies"}
                        </Button>
                      )}
                      {me && a.id !== me.user.id && !a.disabled && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!confirmed || doReset.isPending}
                          title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
                          onClick={async () => {
                            if (
                              await askConfirm(`${a.username} herstellen?`, {
                                confirmLabel: "Herstellen",
                                what: `De 2FA en het wachtwoord van ${a.username} vervallen; je krijgt één keer een tijdelijk wachtwoord dat 1 uur werkt. Alle sessies van dat account worden afgemeld. Bij de volgende login kiest ${a.username} een nieuw wachtwoord en stelt 2FA opnieuw in.`,
                                undo: "Niet ongedaan te maken: het oude wachtwoord en de oude 2FA werken daarna niet meer.",
                              })
                            )
                              doReset.mutate(a.id);
                          }}
                        >
                          Herstellen…
                        </Button>
                      )}
                      {me && a.id !== me.user.id && (a.break_glass || (a.role === "admin" && !a.authentik_linked)) && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!confirmed || setBreakGlass.isPending}
                          title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
                          onClick={async () => {
                            const ok = a.break_glass
                              ? await askConfirm(`${a.username} geen break-glass meer?`, {
                                  confirmLabel: "Weghalen",
                                  what: `${a.username} blijft beheerder en kan daarna aan Authentik gekoppeld worden. Logins geven geen kritieke melding meer.`,
                                  undo: "Opnieuw instellen kan hier.",
                                })
                              : await askConfirm(`${a.username} het break-glass-account maken?`, {
                                  confirmLabel: "Break-glass maken",
                                  what: `${a.username} blijft altijd beheerder, kan nooit aan Authentik gekoppeld worden, en elke login ermee geeft een kritieke melding. Bewaar wachtwoord en 2FA offline.`,
                                  undo: "Weghalen kan hier.",
                                });
                            if (ok)
                              setBreakGlass.mutate({
                                id: a.id,
                                on: !a.break_glass,
                              });
                          }}
                        >
                          {a.break_glass ? "Geen break-glass…" : "Break-glass…"}
                        </Button>
                      )}
                      {me && a.id !== me.user.id && !a.disabled && !a.break_glass && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!confirmed || setRole.isPending}
                          title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
                          onClick={async () => {
                            const naar = a.role === "admin" ? "viewer" : "admin";
                            if (
                              await askConfirm(`${a.username} ${naar === "admin" ? "beheerder maken" : "alleen-lezen maken"}?`, {
                                confirmLabel: "Rol wijzigen",
                                what:
                                  naar === "admin"
                                    ? `${a.username} kan daarna alles wijzigen, ook andere accounts.`
                                    : `${a.username} kan daarna alleen nog kijken; lopende sessies krijgen meteen de nieuwe rol.`,
                                undo: a.authentik_linked
                                  ? "Terugzetten kan hier. Met Authentik-groepen ingesteld kan de volgende login via Authentik de rol opnieuw zetten."
                                  : "Terugzetten kan hier.",
                              })
                            )
                              setRole.mutate({ id: a.id, role: naar });
                          }}
                        >
                          {a.role === "admin" ? "Alleen-lezen…" : "Beheerder…"}
                        </Button>
                      )}
                      {me && a.id !== me.user.id && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!confirmed || toggle.isPending}
                          title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
                          onClick={async () => {
                            const ok = a.disabled
                              ? await askConfirm(`${a.username} weer inschakelen?`, {
                                  confirmLabel: "Inschakelen",
                                  what: `${a.username} kan daarna weer aanmelden met het eigen wachtwoord en de eigen code.`,
                                  undo: "Opnieuw uitschakelen kan hier.",
                                })
                              : await askConfirm(`${a.username} uitschakelen?`, {
                                  confirmLabel: "Uitschakelen",
                                  what: `${a.username} kan niet meer aanmelden, lokaal noch via Authentik; alle sessies worden afgemeld. Er wordt niets verwijderd.`,
                                  undo: "Weer inschakelen kan hier; wachtwoord, 2FA en koppeling blijven bewaard.",
                                });
                            if (ok)
                              toggle.mutate({
                                id: a.id,
                                disabled: !a.disabled,
                              });
                          }}
                        >
                          {a.disabled ? "Inschakelen…" : "Uitschakelen…"}
                        </Button>
                      )}
                      {a.authentik_linked && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!password || unlink.isPending}
                          title={password ? undefined : "Vul eerst je eigen wachtwoord in"}
                          onClick={async () => {
                            if (
                              await askConfirm(`${a.username} ontkoppelen van Authentik?`, {
                                confirmLabel: "Ontkoppelen",
                                what: `Aanmelden via Authentik op ${a.username} kan daarna niet meer; alle sessies van dat account worden afgemeld. Het lokale wachtwoord en de 2FA blijven.`,
                                undo: `${a.username} koppelt opnieuw bij Instellingen → Authentik koppelen, lokaal aangemeld.`,
                              })
                            )
                              unlink.mutate(a.id);
                          }}
                        >
                          Ontkoppelen…
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {sessFor && (
          <div className="space-y-2 rounded border border-slate-200 p-3 dark:border-slate-700">
            <p className="font-medium">Sessies van {sessFor.username}</p>
            {sessions.isError && <Alert>De sessies laden mislukte.</Alert>}
            {sessions.data?.length === 0 && <p className="text-slate-500">Geen actieve sessies.</p>}
            {(sessions.data ?? []).map((x) => (
              <div
                key={x.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800"
              >
                <span>
                  {x.ip} · {x.user_agent.slice(0, 60) || "onbekende browser"}
                  <span className="block text-xs text-slate-500">
                    aangemeld {new Date(x.created_at).toLocaleString("nl-BE")}, laatst actief{" "}
                    {new Date(x.last_seen_at).toLocaleString("nl-BE")}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!confirmed || endSession.isPending}
                  title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
                  onClick={async () => {
                    if (
                      await askConfirm(`Deze sessie van ${sessFor.username} afmelden?`, {
                        confirmLabel: "Afmelden",
                        what: `De browser op ${x.ip} moet opnieuw aanmelden. Het account zelf blijft werken; andere sessies blijven.`,
                        undo: `${sessFor.username} kan gewoon opnieuw aanmelden.`,
                      })
                    )
                      endSession.mutate({ userId: sessFor.id, id: x.id });
                  }}
                >
                  Afmelden…
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="space-y-2 rounded border border-slate-200 p-3 dark:border-slate-700">
          <p className="font-medium">Lokale gebruiker toevoegen</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Gebruikersnaam" htmlFor="accounts-new-name">
              <Input id="accounts-new-name" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </Field>
            <Field label="Rol" htmlFor="accounts-new-role">
              <Select id="accounts-new-role" value={newRole} onChange={(e) => setNewRole(e.target.value as "admin" | "viewer")}>
                <option value="viewer">alleen-lezen (kijker)</option>
                <option value="admin">beheerder</option>
              </Select>
            </Field>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={!newName.trim() || !confirmed || create.isPending}
            title={confirmed ? undefined : "Vul eerst je eigen wachtwoord of code in"}
            onClick={async () => {
              if (
                await askConfirm(`${newName.trim()} aanmaken als ${newRole === "admin" ? "beheerder" : "kijker"}?`, {
                  confirmLabel: "Aanmaken",
                  what: "Je krijgt één keer een tijdelijk wachtwoord dat 24 uur werkt. Bij de eerste login kiest de gebruiker een eigen wachtwoord en stelt 2FA in.",
                  undo: "Uitschakelen kan hier; niets wordt verwijderd.",
                })
              )
                create.mutate();
            }}
          >
            Aanmaken…
          </Button>
          {reset && (
            <Alert kind="success">
              {reset.username} is hersteld. Tijdelijk wachtwoord (staat alleen hier, geef het veilig door):{" "}
              <code className="select-all font-mono">{reset.temp_password}</code>. Het werkt één keer, tot{" "}
              {new Date(reset.expires_at).toLocaleString("nl-BE")}.{" "}
              <button type="button" className="underline" onClick={() => setReset(null)}>
                Verbergen
              </button>
            </Alert>
          )}
          {created && (
            <Alert kind="success">
              {created.username} is aangemaakt. Tijdelijk wachtwoord (staat alleen hier, geef het veilig door):{" "}
              <code className="select-all font-mono">{created.temp_password}</code>. Het werkt één keer, tot{" "}
              {new Date(created.expires_at).toLocaleString("nl-BE")}.{" "}
              <button type="button" className="underline" onClick={() => setCreated(null)}>
                Verbergen
              </button>
            </Alert>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Je eigen wachtwoord"
            htmlFor="accounts-unlink-pw"
            hint="Nodig om een account aan te maken, te ontkoppelen of uit te schakelen"
          >
            <Input
              id="accounts-unlink-pw"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Of je 2FA-code" htmlFor="accounts-code" hint="Met 2FA aan volstaat de code">
            <Input
              id="accounts-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        </div>
        {err && <Alert>{err}</Alert>}
      </div>
    </Card>
  );
}
