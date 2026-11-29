"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api/client";
import type { components } from "./api/schema";

export type SecretInventory = components["schemas"]["SecretInventory"];
export type SecretInventoryItem = components["schemas"]["SecretInventoryItem"];

// useSecretInventory: alle geheimen die ClusterForge bewaart, zonder waarde.
export function useSecretInventory(enabled = true) {
  return useQuery({
    queryKey: ["secret-inventory"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/secrets")),
  });
}
