"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

// Over & updates (plugin over-updates, Jonas 13/12).
export type AboutStatus = components["schemas"]["AboutStatus"];
export type AboutSettings = components["schemas"]["AboutSettings"];
export type AboutRelease = components["schemas"]["AboutRelease"];

const key = ["about"];

export function useAbout() {
  return useQuery({ queryKey: key, queryFn: async () => unwrap(await api.GET("/about")), staleTime: 60_000 });
}

export function useCheckReleases() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/about/check")),
    onSuccess: (d) => qc.setQueryData(key, d),
  });
}

export function useSaveAbout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (b: AboutSettings) => unwrap(await api.PUT("/about/settings", { body: b })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
  });
}

export function useUpdateToRelease() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (b: { tag: string; totp_code?: string; password?: string }) => unwrap(await api.POST("/about/update", { body: b })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
  });
}
