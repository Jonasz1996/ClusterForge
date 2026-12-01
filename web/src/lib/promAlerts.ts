// Backlog 194: de voorbeeldalarmen voor Prometheus als regelbestand. De
// API-gids toont ze en laat ze kopiëren of downloaden als
// clusterforge-alerts.yml; zet dat bestand bij rule_files in
// prometheus.yml. Een Go-test (prom_alerts_test.go) kijkt na dat elke
// metriek hier ook echt op /metrics staat.

export type PromAlert = {
  alert: string;
  expr: string;
  for?: string;
  severity: "critical" | "warning";
  summary: string;
};

export const promAlerts: PromAlert[] = [
  {
    alert: "ClusterForgeWeg",
    expr: 'up{job="clusterforge"} == 0',
    for: "5m",
    severity: "critical",
    summary: "Prometheus kan ClusterForge niet lezen.",
  },
  {
    alert: "ClusterForgeClusterDown",
    expr: "clusterforge_cluster_down == 1",
    for: "5m",
    severity: "critical",
    summary: "Cluster {{ $labels.cluster }} is plat.",
  },
  {
    alert: "ClusterForgeMeldingenFalen",
    expr: "clusterforge_notify_channel_failures >= 3",
    severity: "warning",
    summary: "Meldingskanaal {{ $labels.channel }} levert niets meer af.",
  },
  {
    alert: "ClusterForgeSnapshotVoorToepassenMislukt",
    expr: "clusterforge_apply_snapshot_failed_24h > 0",
    severity: "warning",
    summary:
      "Cluster {{ $labels.cluster }}: {{ $value }} snapshot(s) vóór Toepassen mislukt in 24 uur; Toepassen ging door zonder.",
  },
  {
    alert: "ClusterForgeMeldingskanaalHapert",
    expr: 'clusterforge_notify_deliveries_24h{result="failed"} >= 3',
    severity: "warning",
    summary:
      "Meldingskanaal {{ $labels.channel }} faalde {{ $value }} keer in 24 uur.",
  },
  {
    alert: "ClusterForgeRouteFouten",
    expr: 'sum by (route) (rate(clusterforge_http_request_duration_seconds_count{code="5xx"}[15m])) > 0.1',
    for: "15m",
    severity: "warning",
    summary: "Route {{ $labels.route }} geeft vaak een serverfout.",
  },
  {
    alert: "ClusterForgeKritiekIncident",
    expr: 'clusterforge_incidents_open{severity="critical"} > 0',
    severity: "critical",
    summary: "Er staat een kritiek incident open.",
  },
  {
    alert: "ClusterForgeTakenMislukt",
    expr: 'clusterforge_jobs_finished_24h{status="failed"} > 0',
    severity: "warning",
    summary: "Er zijn taken mislukt het voorbije etmaal.",
  },
  {
    alert: "ClusterForgeSleutelVerloopt",
    expr: "clusterforge_api_token_expiry_seconds < 7 * 86400",
    severity: "warning",
    summary: "API-sleutel {{ $labels.token }} verloopt binnen een week.",
  },
  {
    alert: "ClusterForgeSchijfBijnaVol",
    expr: 'clusterforge_capacity_days_left{kind=~"node|storage|pbs"} < 14',
    severity: "warning",
    summary:
      "{{ $labels.name }} op {{ $labels.location }} is binnen twee weken vol.",
  },
  {
    alert: "ClusterForgeSchijfDefect",
    expr: "clusterforge_disk_smart_ok == 0 or clusterforge_disk_wear_used_ratio > 0.9",
    severity: "critical",
    summary:
      "Schijf {{ $labels.device }} op {{ $labels.node }} faalt of is versleten.",
  },
  {
    alert: "ClusterForgeBackupTeOud",
    expr: 'clusterforge_backup_guests{freshness=~"stale|missing"} > 0',
    for: "1h",
    severity: "warning",
    summary: "Er zijn VM's zonder verse back-up.",
  },
  {
    alert: "ClusterForgeBackupcontroleOud",
    expr: "time() - clusterforge_backup_verify_last_timestamp_seconds > 35 * 86400",
    severity: "warning",
    summary: "Al vijf weken geen back-upcontrole voor {{ $labels.cluster }}.",
  },
  {
    alert: "ClusterForgeToepassenMislukt",
    expr: 'clusterforge_rollouts_7d{status="failed"} > 2',
    severity: "warning",
    summary:
      "Toepassen mislukte deze week meer dan twee keer op {{ $labels.cluster }}.",
  },
  // Backlog 355: Toepassen dat ineens veel langer duurt.
  {
    alert: "ClusterForgeToepassenTraag",
    expr: "clusterforge_rollout_last_duration_seconds > 1800",
    severity: "warning",
    summary:
      "De laatste Toepassen op {{ $labels.cluster }} duurde langer dan een halfuur.",
  },
  // Backlog 356: vastgelopen MariaDB (het zelfherstel van #631).
  {
    alert: "ClusterForgeMariaDBVast",
    expr: "clusterforge_db_stuck == 1",
    for: "15m",
    severity: "warning",
    summary: "MariaDB op {{ $labels.node }} zit al een kwartier vast.",
  },
  {
    alert: "ClusterForgeMariaDBGeeftOp",
    expr: 'clusterforge_db_stuck_actions_24h{action="alarm"} > 0',
    severity: "critical",
    summary:
      "Het zelfherstel van MariaDB op {{ $labels.cluster }} grijpt niet meer in; kijk zelf.",
  },
  {
    alert: "ClusterForgeMislukteLogins",
    expr: 'clusterforge_logins_24h{outcome="failed"} > 20',
    severity: "warning",
    summary: "Veel mislukte logins het voorbije etmaal.",
  },
  {
    alert: "ClusterForgeBeheerderZonder2FA",
    expr: 'clusterforge_accounts{kind="admin_without_2fa"} > 0',
    severity: "warning",
    summary: "Een actief beheerdersaccount heeft geen tweestapsverificatie.",
  },
  // Backlog 334: de lokale noodweg als Authentik plat ligt.
  {
    alert: "ClusterForgeAuthentikOnbereikbaar",
    expr: 'clusterforge_oidc{kind="enabled"} == 1 and on() clusterforge_oidc{kind="reachable"} == 0',
    for: "5m",
    severity: "warning",
    summary:
      "Inloggen via Authentik staat aan, maar Authentik antwoordt niet; lokaal aanmelden werkt.",
  },
  {
    alert: "ClusterForgeGeenBreakGlass",
    expr: 'clusterforge_accounts{kind="break_glass"} == 0 and on() clusterforge_oidc{kind="enabled"} == 1',
    for: "1h",
    severity: "warning",
    summary:
      "Inloggen via Authentik staat aan, maar er is geen break-glass-account.",
  },
  {
    alert: "ClusterForgeBreakGlassNietGetest",
    expr: 'clusterforge_accounts{kind="break_glass_untested"} > 0',
    for: "1h",
    severity: "warning",
    summary:
      "Een break-glass-account is al 90 dagen niet gebruikt; test de noodweg.",
  },
  {
    alert: "ClusterForgeLoginGolf",
    expr: "clusterforge_login_blocked_24h > 5",
    severity: "warning",
    summary: "Logins worden vaak geblokkeerd.",
  },
  {
    alert: "ClusterForgeAgentVast",
    expr: 'clusterforge_agents{state=~"failed|manual"} > 0',
    severity: "warning",
    summary: "Een agent-update is mislukt of vraagt handwerk.",
  },
  {
    alert: "ClusterForgeAgentStil",
    expr: "time() - clusterforge_agent_last_seen_timestamp_seconds > 900",
    severity: "warning",
    summary: "De agent op {{ $labels.node }} laat al een kwartier niets horen.",
  },
  {
    alert: "ClusterForgeKritiekeBevinding",
    expr: 'clusterforge_security_findings_open{severity="kritiek"} > 0',
    severity: "critical",
    summary: "Er staat een kritieke beveiligingsbevinding open.",
  },
  {
    alert: "ClusterForgeBeveiligingsupdates",
    expr: 'clusterforge_updates_pending{kind="security"} > 0',
    for: "3d",
    severity: "warning",
    summary: "Beveiligingsupdates wachten al drie dagen.",
  },
  {
    alert: "ClusterForgeHAProxyBackendPlat",
    expr: "clusterforge_haproxy_backend_down == 1",
    severity: "critical",
    summary: "HAProxy-backend {{ $labels.backend }} is plat.",
  },
  {
    alert: "ClusterForgeDatabasePlat",
    expr: 'clusterforge_database_health{health="down"} == 1',
    severity: "critical",
    summary: "Database {{ $labels.database }} is plat.",
  },
  {
    alert: "ClusterForgeVIPWisselt",
    expr: "clusterforge_vip_owner_changes_24h > 2",
    severity: "warning",
    summary: "VIP {{ $labels.address }} wisselt vaak van eigenaar.",
  },
  {
    alert: "ClusterForgeSyslog",
    expr: "clusterforge_syslog_forward_ok == 0",
    for: "15m",
    severity: "warning",
    summary: "Het logboek raakt niet bij de syslog-server.",
  },
  {
    alert: "ClusterForgeLogboekketen",
    expr: "clusterforge_audit_chain_ok == 0",
    severity: "critical",
    summary: "De hashketen over het logboek klopt niet.",
  },
  {
    alert: "ClusterForgeZabbixRamp",
    expr: 'clusterforge_zabbix_problems{severity="disaster"} > 0',
    severity: "critical",
    summary: "Zabbix meldt een ramp.",
  },
  {
    alert: "ClusterForgeZabbixNietGelezen",
    expr: "time() - clusterforge_zabbix_updated_timestamp_seconds > 600",
    severity: "warning",
    summary: "ClusterForge kan Zabbix al tien minuten niet lezen.",
  },
  {
    alert: "ClusterForgeDrift",
    expr: "clusterforge_drift_findings > 0",
    for: "1d",
    severity: "warning",
    summary: "{{ $labels.node }} wijkt al een dag af van de gewenste staat.",
  },
  {
    alert: "ClusterForgeFailovertestMislukt",
    expr: "clusterforge_failover_test_ok == 0",
    severity: "warning",
    summary: "De laatste failovertest van {{ $labels.cluster }} slaagde niet.",
  },
  {
    alert: "ClusterForgeNietTeruggezet",
    expr: "clusterforge_failover_test_unrestored > 0",
    severity: "critical",
    summary: "Een failovertest zette niet alles terug.",
  },
  {
    alert: "ClusterForgePublicatieProbleem",
    expr: "clusterforge_publish_host_problem > 0",
    for: "30m",
    severity: "warning",
    summary: "Proxy host {{ $labels.domain }} heeft een probleem.",
  },
  {
    alert: "ClusterForgeBouncerPlat",
    expr: 'clusterforge_crowdsec_bouncers{state="down"} > 0',
    for: "15m",
    severity: "warning",
    summary: "Een CrowdSec-bouncer houdt geen bans meer tegen.",
  },
  {
    alert: "ClusterForgeMeldingenBovenGrens",
    expr: 'clusterforge_notify_outcomes_24h{outcome="limited"} > 0',
    for: "5m",
    severity: "warning",
    summary:
      "Er gingen meldingen niet weg omdat er meer dan 30 per uur waren; kijk bij Instellingen → Meldingen wat zo luid is.",
  },
  {
    alert: "ClusterForgeMeldingLangGedempt",
    expr: "clusterforge_notify_muted == 1 unless on (event) clusterforge_notify_muted_until_timestamp_seconds",
    for: "7d",
    severity: "warning",
    summary:
      "De melding {{ $labels.event }} is al een week voor altijd gedempt; is dat nog nodig?",
  },
  {
    alert: "ClusterForgeClusterLangGedempt",
    expr: 'clusterforge_notify_muted_count{kind="cluster"} > 0',
    for: "7d",
    severity: "warning",
    summary:
      "Er is al een week een cluster gedempt; meldingen daarover (behalve kritiek) komen niet. Nog nodig?",
  },
  {
    alert: "ClusterForgeDataNietGelezen",
    expr: "time() - clusterforge_data_last_read_timestamp_seconds > 2 * 86400",
    for: "1h",
    severity: "warning",
    summary:
      "De tabel {{ $labels.table }} werd al twee dagen niet meer gelezen; ververst Power BI nog?",
  },
  {
    alert: "ClusterForgeDataAfgekapt",
    expr: "increase(clusterforge_data_truncated_total[1d]) > 0",
    for: "0m",
    severity: "warning",
    summary:
      "Een rapport vroeg meer dan 50.000 rijen uit {{ $labels.table }} en kreeg er maar een deel; vraag een kortere periode of minder kolommen.",
  },
  {
    alert: "ClusterForgeDataTraag",
    expr: "clusterforge_data_last_read_seconds > 30",
    for: "0m",
    severity: "warning",
    summary:
      "De tabel {{ $labels.table }} had {{ $value }} s nodig; vraag een kortere periode of minder kolommen voor de vernieuwing van het rapport hapert.",
  },
  {
    alert: "ClusterForgeKubeApiWeg",
    expr: "clusterforge_kube_api_ok == 0",
    for: "5m",
    severity: "critical",
    summary: "De Kubernetes-API van {{ $labels.cluster }} antwoordt niet.",
  },
  {
    alert: "ClusterForgeKubeNietBijgewerkt",
    expr: "time() - clusterforge_kube_synced_timestamp_seconds > 1800",
    for: "10m",
    severity: "warning",
    summary: "ClusterForge las {{ $labels.cluster }} al een halfuur niet meer.",
  },
  {
    alert: "ClusterForgeKubeWorkloadsNietKlaar",
    expr: "clusterforge_kube_workloads_not_ready > 0",
    for: "15m",
    severity: "warning",
    summary:
      "{{ $labels.cluster }} heeft deployments of statefulsets die niet klaar zijn.",
  },
  {
    alert: "ClusterForgeOPNsenseNodeOffline",
    expr: "clusterforge_opnsense_node_online == 0",
    for: "5m",
    severity: "critical",
    summary:
      "Firewall {{ $labels.node }} van {{ $labels.firewall }} is niet bereikbaar.",
  },
  {
    alert: "ClusterForgeKubeNodeNietKlaar",
    expr: "clusterforge_kube_nodes_not_ready > 0",
    for: "10m",
    severity: "warning",
    summary: "{{ $labels.cluster }} heeft een node die niet Ready is.",
  },
  {
    alert: "ClusterForgeKubePodsProbleem",
    expr: 'clusterforge_kube_pods{state="problem"} > 0',
    for: "15m",
    severity: "warning",
    summary: "{{ $labels.cluster }} heeft pods die blijven herstarten.",
  },
  {
    alert: "ClusterForgeCARPGeenMaster",
    expr: "clusterforge_opnsense_carp_master_ok == 0",
    for: "2m",
    severity: "critical",
    summary:
      "Firewall {{ $labels.firewall }} heeft geen eenduidige CARP-master.",
  },
  {
    alert: "ClusterForgeCARPOnderhoud",
    expr: "clusterforge_opnsense_carp_maintenance == 1",
    for: "1h",
    severity: "warning",
    summary: "{{ $labels.node }} staat al een uur in CARP-onderhoudsmodus.",
  },
];

function yamlString(s: string): string {
  return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

// promAlertsYAML geeft het regelbestand voor Prometheus.
export function promAlertsYAML(rules: PromAlert[] = promAlerts): string {
  const lines = ["groups:", "  - name: clusterforge", "    rules:"];
  for (const r of rules) {
    lines.push(`      - alert: ${r.alert}`);
    lines.push(
      `        expr: ${r.expr.includes(": ") || r.expr.startsWith("{") ? yamlString(r.expr) : r.expr}`,
    );
    if (r.for) lines.push(`        for: ${r.for}`);
    lines.push("        labels:", `          severity: ${r.severity}`);
    lines.push(
      "        annotations:",
      `          summary: ${yamlString(r.summary)}`,
    );
  }
  return lines.join("\n") + "\n";
}

// downloadPromAlerts bewaart het regelbestand als clusterforge-alerts.yml.
export function downloadPromAlerts(rules: PromAlert[] = promAlerts) {
  const url = URL.createObjectURL(
    new Blob([promAlertsYAML(rules)], { type: "application/yaml" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "clusterforge-alerts.yml";
  a.click();
  URL.revokeObjectURL(url);
}

// Backlog 231: de lijst is lang; de gids toont ze per groep. De groep volgt
// uit de metrieken in de uitdrukking, de eerste die past.
const alertGroups: [test: RegExp, group: string][] = [
  [/_notify_/, "Meldingen"],
  [/_data_/, "Data en rapporten"],
  [/_kube_/, "Kubernetes"],
  [/_opnsense_/, "OPNsense"],
  [/_zabbix_/, "Zabbix"],
  [/_(backup|capacity|disk)_/, "Back-ups en schijven"],
  [/_(login|security|updates|audit|crowdsec|api_token|syslog)/, "Beveiliging"],
];

export function promAlertGroup(a: PromAlert): string {
  for (const [re, g] of alertGroups) if (re.test(a.expr)) return g;
  return "Algemeen";
}

// promAlertGroups geeft de groepen in een vaste volgorde, Algemeen eerst.
export function promAlertGroups(rules: PromAlert[] = promAlerts): string[] {
  const seen = new Set(rules.map(promAlertGroup));
  return ["Algemeen", ...alertGroups.map(([, g]) => g)].filter(
    (g, i, all) => seen.has(g) && all.indexOf(g) === i,
  );
}
