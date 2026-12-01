"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type Health = components["schemas"]["Health"];
type Part = "ok" | "unreachable" | "off";

// Backlog 94: bovenaan "ClusterForge zelf" in één regel of de database,
// VictoriaMetrics en NATS antwoorden, uit /api/v1/health.
export function SelfHealth() {
  const q = useQuery({
    queryKey: ["health", "self"],
    queryFn: async () => {
      const r = await api.GET("/health");
      // Bij 503 (database plat) zit de toestand in het foutantwoord.
      return r.data ?? (r.error as unknown as Health | undefined) ?? null;
    },
    refetchInterval: 30_000,
  });
  const h = q.data;
  if (!h) return null;
  const parts: [string, Part, string][] = [
    ["Database", h.database, "PostgreSQL: zonder werkt ClusterForge niet."],
    [
      "VictoriaMetrics",
      h.metrics,
      "Grafieken en trends; zonder werkt de rest verder.",
    ],
    [
      "NATS",
      h.nats,
      "Verbinding met de agents op de nodes; zonder krijgen ze geen opdrachten.",
    ],
  ];
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Gezondheid van de server"
    >
      <span className="text-slate-500">Gezondheid:</span>
      {parts.map(([label, v, hint]) => (
        <span key={label} title={hint}>
          <Badge tone={v === "ok" ? "green" : v === "off" ? "slate" : "red"}>
            {label}{" "}
            {v === "ok" ? "werkt" : v === "off" ? "uit" : "onbereikbaar"}
          </Badge>
        </span>
      ))}
    </div>
  );
}
