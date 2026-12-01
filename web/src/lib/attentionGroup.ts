import type { AttentionItem } from "@/lib/attention";

// Backlog 48: zoeken en groeperen in "Wat moet ik doen". Het onderwerp komt
// uit de link van de regel: die wijst naar de pagina waar je het oplost.

const topics: [prefix: string, label: string][] = [
  ["/clusters", "Clusters"],
  ["/nodes", "Nodes"],
  ["/back-ups", "Back-ups"],
  ["/pbs", "Back-ups"],
  ["/databases", "Databases"],
  ["/updates", "Updates"],
  ["/onderhoud", "Onderhoud en capaciteit"],
  ["/incidenten", "Incidenten"],
  ["/kwetsbaarheden", "Beveiliging"],
  ["/firewall", "Beveiliging"],
  ["/logboek", "Beveiliging"],
  ["/crowdsec", "Beveiliging"],
  ["/soc", "Beveiliging"],
  ["/certificaten", "Certificaten"],
  ["/zabbix", "Bewaking"],
  ["/monitoring", "Bewaking"],
  ["/logs", "Bewaking"],
  ["/proxmox", "Proxmox"],
  ["/instellingen", "Instellingen"],
  ["/taken", "Taken"],
];

export function attentionTopic(it: AttentionItem): string {
  const path = it.href.split(/[?#]/)[0];
  for (const [p, label] of topics) {
    if (path === p || path.startsWith(p + "/")) return label;
  }
  return "Overige";
}

// matches zoekt in titel, detail en uitleg, zonder hoofdletters of accenten.
export function attentionMatches(it: AttentionItem, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  const hay = fold(
    [it.title, it.detail ?? "", it.help ?? "", attentionTopic(it)].join(" "),
  );
  return q.split(/\s+/).every((w) => hay.includes(w));
}

function fold(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// byTopic groepeert op onderwerp; groepen met iets roods eerst, dan op naam.
export function attentionByTopic(
  items: AttentionItem[],
): { topic: string; items: AttentionItem[] }[] {
  const m = new Map<string, AttentionItem[]>();
  for (const it of items) {
    const t = attentionTopic(it);
    m.set(t, [...(m.get(t) ?? []), it]);
  }
  const red = (l: AttentionItem[]) => l.some((i) => i.tone === "red");
  return [...m.entries()]
    .map(([topic, list]) => ({
      topic,
      items: [
        ...list.filter((i) => i.tone === "red"),
        ...list.filter((i) => i.tone !== "red"),
      ],
    }))
    .sort(
      (a, b) =>
        Number(red(b.items)) - Number(red(a.items)) ||
        a.topic.localeCompare(b.topic, "nl"),
    );
}

// attentionText maakt van de lijst platte tekst voor een ticket of chat
// (backlog 60): rood eerst, met detail, sinds wanneer en het adres.
export function attentionText(
  items: AttentionItem[],
  origin: string,
  now = Date.now(),
): string {
  const red = items.filter((i) => i.tone === "red");
  const rest = items.filter((i) => i.tone !== "red");
  const line = (it: AttentionItem) => {
    const parts = [`${it.tone === "red" ? "[ROOD]" : "[ORANJE]"} ${it.title}`];
    if (it.detail) parts.push(`  ${it.detail}`);
    const extra: string[] = [];
    if (it.since)
      extra.push(
        `open sinds ${new Date(it.since).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
      );
    if (it.href) extra.push(origin + it.href);
    if (extra.length) parts.push(`  ${extra.join(" · ")}`);
    return parts.join("\n");
  };
  const head = `Wat moet ik doen (${new Date(now).toLocaleString("nl-BE", { dateStyle: "short", timeStyle: "short" })}): ${red.length} rood, ${rest.length} oranje`;
  return [head, "", ...[...red, ...rest].map(line)].join("\n");
}
