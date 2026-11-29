"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api/client";
import type { components } from "./api/schema";

export type CertificateOverview = components["schemas"]["CertificateOverview"];
export type CertificateItem = components["schemas"]["CertificateItem"];
export type CertificateStatus = CertificateItem["status"];

// useCertificates: alle certificaten die ClusterForge kent (module 18).
export function useCertificates() {
  return useQuery({
    queryKey: ["certificates"],
    queryFn: async () => unwrap(await api.GET("/certificates")),
    refetchInterval: 300_000,
  });
}
