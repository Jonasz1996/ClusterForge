"use client";

// Config-back-up (plugin configbackup, 8/12); de velden staan in
// internal/configbackup.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiFetch, getCsrfToken, unwrap } from "./api/client";
import { authBody } from "./opnsense";

export type CbSettings = {
  every_hours: number;
  keep: number;
  all_nodes: boolean;
  linux_paths: string[];
  proxmox_paths: string[];
  pbs_paths: string[];
};

export type CbNode = {
  id: string;
  hostname: string;
  cluster: string;
  kind: "proxmox" | "pbs" | "linux" | "opnsense" | "truenas";
  protocol: number;
  online: boolean;
  supported: boolean;
  enabled: boolean;
  extra_paths: string[];
  skip_paths: string[];
  paths: string[];
  tried_at?: string;
  error?: string;
  versions: number;
  last_at?: string;
  seen_at?: string;
  why?: string;
};

export type CbFirewall = {
  id: string;
  name: string;
  url: string;
  verify_tls: boolean;
  enabled: boolean;
  tried_at?: string;
  error?: string;
  versions: number;
  last_at?: string;
  seen_at?: string;
};

export type CbOverview = { settings: CbSettings; nodes: CbNode[]; firewalls: CbFirewall[]; has_key: boolean };

export type CbFile = { path: string; size: number; mode: number; uid: number; gid: number; link?: string; secret?: boolean };

export type CbVersion = {
  id: string;
  taken_at: string;
  seen_at: string;
  reason: string;
  format: "tar.gz" | "xml";
  size: number;
  files: number;
  pinned: boolean;
  note: string;
  node_id?: string;
  opnsense_id?: string;
  manifest: {
    files?: CbFile[];
    missing?: string[];
    skipped?: { path: string; why: string }[];
    opnsense?: { hostname: string; revision_time?: string; revision_at?: string; revision_user?: string; revision_desc?: string };
  };
};

export type CbFileDiff = {
  path: string;
  status: "added" | "removed" | "changed" | "meta";
  secret?: boolean;
  diff?: string;
  changed?: number;
  note?: string;
};

export type CbDiff = { from?: CbVersion; to: CbVersion; files: CbFileDiff[] };

export type CbRestored = { path: string; saved?: string; error?: string };
export type CbRestoreResult = { before?: CbVersion; restored?: CbRestored[]; message?: string };

export type CbTarget = { kind: "node"; id: string; name: string } | { kind: "opnsense"; id: string; name: string };

export function useConfigBackups() {
  return useQuery({
    queryKey: ["configbackup"],
    queryFn: async () => unwrap(await api.GET("/config-backups")) as unknown as CbOverview,
    refetchInterval: 60_000,
  });
}

export function useCbVersions(t: CbTarget | null) {
  return useQuery({
    queryKey: ["configbackup", "versions", t?.kind, t?.id],
    queryFn: async () => {
      const res =
        t!.kind === "node"
          ? await api.GET("/config-backups/nodes/{nodeId}/versions", { params: { path: { nodeId: t!.id } } })
          : await api.GET("/config-backups/opnsense/{firewallId}/versions", { params: { path: { firewallId: t!.id } } });
      return (unwrap(res) as unknown as { items: CbVersion[] }).items;
    },
    enabled: !!t,
  });
}

export function useCbVersion(id: string | null) {
  return useQuery({
    queryKey: ["configbackup", "version", id],
    queryFn: async () =>
      unwrap(await api.GET("/config-backups/versions/{versionId}", { params: { path: { versionId: id! } } })) as unknown as CbVersion,
    enabled: !!id,
  });
}

export function useCbDiff(id: string | null) {
  return useQuery({
    queryKey: ["configbackup", "diff", id],
    queryFn: async () =>
      unwrap(await api.GET("/config-backups/versions/{versionId}/diff", { params: { path: { versionId: id! } } })) as unknown as CbDiff,
    enabled: !!id,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["configbackup"] });
}

export function useCbSettingsSave() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (b: CbSettings) =>
      unwrap(await api.PUT("/config-backups/settings", { body: b as unknown as Record<string, never> })) as unknown as CbSettings,
    onSuccess: done,
  });
}

export function useCbNodeSave() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, ...b }: { id: string; enabled: boolean; extra_paths: string[]; skip_paths: string[] }) =>
      unwrap(await api.PUT("/config-backups/nodes/{nodeId}", { params: { path: { nodeId: id } }, body: b })) as unknown as CbNode,
    onSuccess: done,
  });
}

export function useCbRun() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (t: CbTarget) => {
      const res =
        t.kind === "node"
          ? await api.POST("/config-backups/nodes/{nodeId}/run", { params: { path: { nodeId: t.id } } })
          : await api.POST("/config-backups/opnsense/{firewallId}/run", { params: { path: { firewallId: t.id } } });
      return unwrap(res) as unknown as { version: CbVersion; new: boolean };
    },
    onSuccess: done,
  });
}

export type CbFirewallInput = { name: string; url: string; verify_tls: boolean; enabled: boolean; key: string; secret: string };

export function useCbFirewallSave() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, ...b }: CbFirewallInput & { id?: string }) =>
      unwrap(
        id
          ? await api.PUT("/config-backups/opnsense/{firewallId}", { params: { path: { firewallId: id } }, body: b })
          : await api.POST("/config-backups/opnsense", { body: b }),
      ) as unknown as CbFirewall,
    onSuccess: done,
  });
}

export function useCbFirewallDelete() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.DELETE("/config-backups/opnsense/{firewallId}", { params: { path: { firewallId: id } } });
      if (res.error) unwrap(res);
    },
    onSuccess: done,
  });
}

export function useCbImport() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, data, export_password }: { id: string; data: string; export_password: string }) =>
      unwrap(
        await api.POST("/config-backups/opnsense/{firewallId}/import", {
          params: { path: { firewallId: id } },
          body: { data, export_password },
        }),
      ) as unknown as { version: CbVersion; new: boolean },
    onSuccess: done,
  });
}

export function useCbPin() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, pinned, note }: { id: string; pinned: boolean; note: string }) =>
      unwrap(
        await api.PUT("/config-backups/versions/{versionId}/pin", { params: { path: { versionId: id } }, body: { pinned, note } }),
      ) as unknown as CbVersion,
    onSuccess: done,
  });
}

export type CbRestoreInput = {
  id: string;
  code: string;
  paths?: string[];
  via?: "api" | "web";
  reboot?: boolean;
  web_user?: string;
  web_password?: string;
};

export function useCbRestore() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, code, ...b }: CbRestoreInput) =>
      unwrap(
        await api.POST("/config-backups/versions/{versionId}/restore", {
          params: { path: { versionId: id } },
          body: { ...b, ...authBody(code) },
        }),
      ) as unknown as CbRestoreResult,
    onSuccess: done,
  });
}

// downloadCbVersion haalt een versie (met geheimen) en laat de browser hem
// bewaren; altijd met code of wachtwoord. exportPassword versleutelt een
// config.xml zoals OPNsense zelf.
export async function downloadCbVersion(id: string, code: string, exportPassword: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const csrf = getCsrfToken();
  if (csrf) headers["X-CSRF-Token"] = csrf;
  const res = await apiFetch(`/api/v1/config-backups/versions/${id}/download`, {
    method: "POST",
    credentials: "same-origin",
    headers,
    body: JSON.stringify({ ...authBody(code), export_password: exportPassword }),
  });
  if (!res.ok) {
    const e = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(e?.message ?? `Downloaden mislukt (${res.status})`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "config";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

export const kindLabel: Record<CbNode["kind"], string> = {
  proxmox: "Proxmox-host",
  pbs: "Backup Server",
  linux: "Linux",
  opnsense: "OPNsense (agent)",
  truenas: "TrueNAS",
};
