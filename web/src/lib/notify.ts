"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./api/client";
import type { components } from "./api/schema";

export type NotifySettings = components["schemas"]["NotifySettings"];
export type NotifyRules = components["schemas"]["NotifyRules"];
export type NotifyInput = components["schemas"]["NotifyInput"];

const key = ["notify"] as const;

export function useNotify() {
  return useQuery({
    queryKey: key,
    queryFn: async () => unwrap(await api.GET("/notify")),
  });
}

export function useSetNotify() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: NotifyInput) =>
      unwrap(await api.PUT("/notify", { body })),
    onSuccess: (data) => qc.setQueryData(key, data),
  });
}

export function useTestNotify() {
  // Backlog 78: met een kanaal-id alleen naar dat kanaal.
  return useMutation({
    mutationFn: async (channel?: string) =>
      unwrap(
        await api.POST("/notify/test", {
          params: { query: channel ? { channel } : {} },
        }),
      ).results,
  });
}
