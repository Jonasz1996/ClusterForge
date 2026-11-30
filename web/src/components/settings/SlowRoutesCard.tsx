"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge, Card } from "@/components/ui";
import { formatWhen } from "@/lib/docs";
import { call } from "@/lib/replace";

// Backlog 83: de traagste API-routes sinds de start van deze server, uit
// dezelfde meting als /metrics. Alleen voor beheerders.

type Route = {
  method: string;
  route: string;
  count: number;
  avg_ms: number;
  p95_ms: number;
  errors: number;
};

const ms = (v: number) =>
  v >= 1000
    ? `${(v / 1000).toFixed(1).replace(".", ",")} s`
    : `${Math.round(v)} ms`;

export function SlowRoutesCard() {
  const q = useQuery({
    queryKey: ["self", "routes"],
    queryFn: () =>
      call<{
        since: string;
        routes: Route[];
        failing?: { route: string; total: number; errors: number }[];
        metrics_read?: { at: string; token: string };
      }>("GET", "/self/routes"),
    refetchInterval: 60_000,
  });
  const d = q.data;
  return (
    <Card title="Traagste API-routes">
      <div className="space-y-3 text-sm">
        <p className="text-slate-600 dark:text-slate-400">
          Hoe lang de API gemiddeld nodig heeft per route, sinds deze server
          startte{d && ` (${formatWhen(d.since)})`}. Routes met minder dan vijf
          aanvragen staan er niet bij. Een scraper leest hetzelfde als
          clusterforge_http_request_duration_seconds.
        </p>
        {d && (
          <p className="text-xs text-slate-500">
            {d.metrics_read
              ? `/metrics laatst gelezen ${formatWhen(d.metrics_read.at)} met token "${d.metrics_read.token}".`
              : "/metrics werd sinds de start van deze server nog niet gelezen."}
          </p>
        )}
        {d && (d.failing ?? []).length > 0 && (
          <div>
            <h4 className="mb-1 font-medium">Serverfouten het laatste uur</h4>
            <ul className="space-y-1">
              {d.failing!.map((f) => (
                <li key={f.route} className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      f.errors >= 10 && f.errors * 5 >= f.total
                        ? "red"
                        : "amber"
                    }
                  >
                    {`${f.errors} van ${f.total}`}
                  </Badge>
                  <code className="font-mono text-xs break-all">{f.route}</code>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-slate-500">
              Rood is wat ook in Wat moet ik doen staat (minstens 10 fouten en
              een vijfde van de aanvragen). Kijk in de log van de server naar
              &quot;interne fout&quot; met dat pad.
            </p>
          </div>
        )}
        {d && d.routes.length === 0 && (
          <p className="text-slate-500">Nog te weinig aanvragen.</p>
        )}
        {d && d.routes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Route</th>
                  <th className="py-1 pr-3 font-medium">Aanvragen</th>
                  <th className="py-1 pr-3 font-medium">Gemiddeld</th>
                  <th className="py-1 pr-3 font-medium">95 % binnen</th>
                  <th className="py-1 pr-3 font-medium">Fouten (5xx)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {d.routes.map((r) => (
                  <tr key={`${r.method} ${r.route}`}>
                    <td className="py-1.5 pr-3">
                      <code className="font-mono text-xs break-all">
                        {r.method} {r.route}
                      </code>
                    </td>
                    <td className="py-1.5 pr-3">
                      {r.count.toLocaleString("nl-BE")}
                    </td>
                    <td className="py-1.5 pr-3">
                      <Badge
                        tone={
                          r.avg_ms >= 2000
                            ? "red"
                            : r.avg_ms >= 500
                              ? "amber"
                              : "slate"
                        }
                      >
                        {ms(r.avg_ms)}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-3">
                      {r.p95_ms < 0 ? "meer dan 10 s" : ms(r.p95_ms)}
                    </td>
                    <td className="py-1.5 pr-3">
                      {r.errors > 0 ? (
                        <Badge tone="red">{r.errors}</Badge>
                      ) : (
                        "0"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
