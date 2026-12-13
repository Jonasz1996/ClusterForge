"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { api, unwrap } from "@/lib/api/client";
import { meQueryKey, useMe } from "@/lib/auth";
import { localizeNav } from "@/lib/nav";
import en from "@/locales/en.json";
import nl from "@/locales/nl.json";

// Meertaligheid (Jonas 13/12). Elke tekst staat in een vertaalbestand
// (src/locales/<taal>.json, platte sleutels); de code gebruikt alleen
// sleutels: t("about.title"). Een taal erbij = een bestand erbij, hier in
// dictionaries en in internal/locale (Available) op de server.
// Zonder vertaling valt een sleutel terug op Engels, dan op de sleutel.
//
// Welke taal: je eigen keuze (Instellingen → Taal), anders de standaardtaal
// van de installatie, anders Engels. Op de loginpagina de standaardtaal.
//
// Pagina's die nog niet omgezet zijn, tonen hun Nederlandse tekst; ze gaan
// scherm per scherm over naar sleutels.

export const dictionaries: Record<string, Record<string, string>> = { en, nl };
export const languageNames: Record<string, string> = { en: "English", nl: "Nederlands" };
export type Vars = Record<string, string | number>;

const storageKey = "cf-locale";
const localeKey = ["locale"] as const;

export function usePublicLocale(enabled = true) {
  return useQuery({
    queryKey: localeKey,
    queryFn: async () => unwrap(await api.GET("/locale")),
    staleTime: 5 * 60_000,
    enabled,
  });
}

function stored(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem(storageKey) ?? undefined;
  } catch {
    return undefined;
  }
}

// useLocale geeft de taal van deze gebruiker.
export function useLocale(): string {
  const me = useMe().data;
  const pub = usePublicLocale(me === null).data;
  const l = me ? (me.locale ?? me.default_locale) : pub?.default_locale;
  const chosen = l ?? stored() ?? "en";
  return dictionaries[chosen] ? chosen : "en";
}

export function translate(locale: string, key: string, vars?: Vars): string {
  const s = dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

// useT geeft t(sleutel, variabelen) in de taal van deze gebruiker.
export function useT(): (key: string, vars?: Vars) => string {
  const locale = useLocale();
  return useCallback((key: string, vars?: Vars) => translate(locale, key, vars), [locale]);
}

// useTOr vertaalt een sleutel die niet altijd bestaat, zoals
// "plugin.<key>.description": zonder vertaling in deze taal blijft de tekst
// die de server gaf (geen terugval op Engels: dat zou een Nederlandse
// tekst van de server door Engels vervangen voor nl).
export function useTOr(): (key: string, fallback: string) => string {
  const locale = useLocale();
  return useCallback((key: string, fallback: string) => dictionaries[locale]?.[key] ?? fallback, [locale]);
}

// useLocaleSync zet <html lang>, onthoudt de taal voor de volgende keer en
// vertaalt het menu (de lijst in nav.ts).
export function useLocaleSync(): string {
  const locale = useLocale();
  localizeNav((k) => dictionaries[locale]?.[k]);
  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(storageKey, locale);
    } catch {
      // privévenster: niet onthouden
    }
  }, [locale]);
  return locale;
}

export function useSetMyLocale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (locale: string | null) => {
      unwrap(await api.PUT("/auth/me/locale", { body: { locale } }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: meQueryKey }),
  });
}

export function useSetDefaultLocale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (default_locale: string) => unwrap(await api.PUT("/locale", { body: { default_locale } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: localeKey });
      void qc.invalidateQueries({ queryKey: meQueryKey });
    },
  });
}
