// Package httpapi bevat de HTTP-server: de REST-API onder /api/v1 en de
// ingebedde webinterface op alle andere paden.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"slices"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Jonasz1996/clusterforge/internal/agentconf"
	"github.com/Jonasz1996/clusterforge/internal/agentdist"
	"github.com/Jonasz1996/clusterforge/internal/agents"
	"github.com/Jonasz1996/clusterforge/internal/agentupgrade"
	"github.com/Jonasz1996/clusterforge/internal/aiverslag"
	"github.com/Jonasz1996/clusterforge/internal/assistant"
	"github.com/Jonasz1996/clusterforge/internal/audit"
	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/backups"
	"github.com/Jonasz1996/clusterforge/internal/capacity"
	"github.com/Jonasz1996/clusterforge/internal/commands"
	"github.com/Jonasz1996/clusterforge/internal/components"
	"github.com/Jonasz1996/clusterforge/internal/config"
	"github.com/Jonasz1996/clusterforge/internal/cronjobs"
	"github.com/Jonasz1996/clusterforge/internal/crowdsec"
	"github.com/Jonasz1996/clusterforge/internal/databases"
	"github.com/Jonasz1996/clusterforge/internal/deploy"
	"github.com/Jonasz1996/clusterforge/internal/deps"
	"github.com/Jonasz1996/clusterforge/internal/disaster"
	"github.com/Jonasz1996/clusterforge/internal/diskwatch"
	"github.com/Jonasz1996/clusterforge/internal/dockerhost"
	"github.com/Jonasz1996/clusterforge/internal/docs"
	"github.com/Jonasz1996/clusterforge/internal/drift"
	"github.com/Jonasz1996/clusterforge/internal/eventarchive"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/eventseal"
	"github.com/Jonasz1996/clusterforge/internal/failover"
	"github.com/Jonasz1996/clusterforge/internal/firewall"
	"github.com/Jonasz1996/clusterforge/internal/gitops"
	"github.com/Jonasz1996/clusterforge/internal/haproxymon"
	"github.com/Jonasz1996/clusterforge/internal/heal"
	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/inventory"
	"github.com/Jonasz1996/clusterforge/internal/jobs"
	"github.com/Jonasz1996/clusterforge/internal/kube"
	"github.com/Jonasz1996/clusterforge/internal/kubelessons"
	"github.com/Jonasz1996/clusterforge/internal/kubenodes"
	"github.com/Jonasz1996/clusterforge/internal/lifecycle"
	"github.com/Jonasz1996/clusterforge/internal/live"
	"github.com/Jonasz1996/clusterforge/internal/logs"
	"github.com/Jonasz1996/clusterforge/internal/mailrelay"
	"github.com/Jonasz1996/clusterforge/internal/metrics"
	"github.com/Jonasz1996/clusterforge/internal/notify"
	"github.com/Jonasz1996/clusterforge/internal/opnsense"
	"github.com/Jonasz1996/clusterforge/internal/pbs"
	"github.com/Jonasz1996/clusterforge/internal/proxmox"
	"github.com/Jonasz1996/clusterforge/internal/publish"
	"github.com/Jonasz1996/clusterforge/internal/pvehost"
	"github.com/Jonasz1996/clusterforge/internal/recipes"
	"github.com/Jonasz1996/clusterforge/internal/replace"
	"github.com/Jonasz1996/clusterforge/internal/reports"
	"github.com/Jonasz1996/clusterforge/internal/resources"
	"github.com/Jonasz1996/clusterforge/internal/risk"
	"github.com/Jonasz1996/clusterforge/internal/rollout"
	"github.com/Jonasz1996/clusterforge/internal/secrets"
	"github.com/Jonasz1996/clusterforge/internal/security"
	"github.com/Jonasz1996/clusterforge/internal/selfhost"
	"github.com/Jonasz1996/clusterforge/internal/soc"
	"github.com/Jonasz1996/clusterforge/internal/stacks"
	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/internal/syslogfwd"
	"github.com/Jonasz1996/clusterforge/internal/topo"
	"github.com/Jonasz1996/clusterforge/internal/truenas"
	"github.com/Jonasz1996/clusterforge/internal/updates"
	"github.com/Jonasz1996/clusterforge/internal/upkeep"
	"github.com/Jonasz1996/clusterforge/internal/webui"
	"github.com/Jonasz1996/clusterforge/internal/zabbixagent"
	"github.com/Jonasz1996/clusterforge/internal/zabbixmon"
)

type Server struct {
	cfg config.Config
	// attnCache en attnTTL: korte cache voor "Wat moet ik doen" (backlog 9).
	attnCache    attnCache
	attnTTL      time.Duration
	log          *slog.Logger
	pool         *pgxpool.Pool
	q            *store.Queries
	ev           *events.Writer
	auth         *auth.Service
	audit        *audit.Service
	inv          *inventory.Service
	agents       *agents.Service
	bus          AgentBus
	hub          *live.Hub
	metrics      *metrics.Client
	pve          *proxmox.Service
	jobs         *jobs.Runner
	life         *lifecycle.Service
	deploy       *deploy.Service
	backups      *backups.Service
	drift        *drift.Service
	failover     *failover.Service
	disaster     *disaster.Service
	deps         *deps.Service
	rollout      *rollout.Service
	git          *gitops.Service
	assistant    *assistant.Service
	risk         *risk.Service
	topo         *topo.Service
	docs         *docs.Service
	reports      *reports.Service
	kube         *kube.Service
	databases    *databases.Service
	cronjobs     *cronjobs.Service
	heal         *heal.Service
	components   *components.Service
	kubeNodes    *kubenodes.Service
	lessons      *kubelessons.Engine
	version      string
	upgrades     *agentupgrade.Service
	agentConf    *agentconf.Service
	selfHost     *selfhost.Service
	replace      *replace.Service
	mailrelay    *mailrelay.Service
	updates      *updates.Service
	crowdsec     *crowdsec.Service
	notify       *notify.Service
	archive      *eventarchive.Service
	seal         *eventseal.Service
	disk         *diskwatch.Service
	upkeep       *upkeep.Service
	zabbixAgents *zabbixagent.Service
	zabbixMon    *zabbixmon.Service
	soc          *soc.Service
	security     *security.Service
	stacks       *stacks.Service
	logs         *logs.Service
	firewall     *firewall.Service
	pvehosts     *pvehost.Service
	capacity     *capacity.Service
	syslog       *syslogfwd.Service
	haproxy      *haproxymon.Service
	resources    *resources.Service
	pbs          *pbs.Service
	truenas      *truenas.Service
	aiverslag    *aiverslag.Service
	opnsense     *opnsense.Service
	publish      *publish.Service
	docker       *dockerhost.Service
	commands     *commands.Service
	recipes      *recipes.Service
	loginLimiter *ipLimiter
	// tokenLimiter remt per API-token (backlog 46): een dashboard of
	// scraper die op hol slaat, kan de server niet platleggen.
	tokenLimiter *ipLimiter
	// tokenLimiterHigh remt tokens met rate high (backlog 88).
	tokenLimiterHigh *ipLimiter
	// tokenLimited telt per token de geremde aanvragen (backlog 58).
	tokenLimited *hourCounter
	// tokenUsage telt aanvragen per API-token voor het weekrapport (backlog 98).
	tokenUsage *tokenUsage
	// importLimiter remt per importsleutel (cfi_, backlog 69).
	importLimiter *ipLimiter
	// importLimiterHigh: voor sleutels met de ruime rem (backlog 97).
	importLimiterHigh *ipLimiter
	// routes meet per API-route de duur van de aanvragen (backlog 67).
	routes *routeStats
	// loginTimeout en sessionTimeout begrenzen het databasewerk van een login
	// en van de sessiecontrole voor elke API-call. Een volle pool of een slot
	// in PostgreSQL geeft dan een fout in plaats van een request die blijft
	// hangen.
	loginTimeout   time.Duration
	sessionTimeout time.Duration
	// recoveryLimiter remt "Kan niet inloggen?".
	recoveryLimiter *ipLimiter
	// enrollLimiter remt het raden van enrollmenttokens.
	enrollLimiter *ipLimiter
	// throttle remt events die een aanvaller gratis kan laten schrijven.
	throttle *events.Throttle
	// dashCache houdt de cijfers van de dashboard-API even bij.
	dashCache dashboardCache
	// homeCache houdt de apps van de homepage-API v2 even bij (fase 36).
	homeCache homeAppsCache
	homeStats appStatsCache
	// box versleutelt het clientgeheim van Authentik; nil zonder
	// CF_MASTER_KEY.
	box *secrets.Box
	// oidc praat met Authentik voor inloggen via OIDC.
	oidc oidcState
}

var _ gen.ServerInterface = (*Server)(nil)

// Deps zijn de onderdelen die de server gebruikt; main maakt ze aan en
// start hun achtergrondwerk.
type Deps struct {
	// AttentionCache is hoe lang "Wat moet ik doen" in de cache blijft;
	// 0 zet de cache uit.
	AttentionCache time.Duration
	Config         config.Config
	Log            *slog.Logger
	Pool           *pgxpool.Pool
	Auth           *auth.Service
	Bus            AgentBus
	Hub            *live.Hub
	Proxmox        *proxmox.Service
	Jobs           *jobs.Runner
	// Lifecycle voert acties op nodes uit via hun agent.
	Lifecycle *lifecycle.Service
	// Deploy rolt clusters uit templates uit.
	Deploy *deploy.Service
	// Backups leest de back-ups uit Proxmox en bewaakt hun versheid.
	Backups *backups.Service
	// Drift vergelijkt de nodes met de gewenste staat.
	Drift *drift.Service
	// Failover voert failovertests uit.
	Failover *failover.Service
	// Disaster voert rampoefeningen uit.
	Disaster *disaster.Service
	// Deps beheert diensten en afhankelijkheden.
	Deps *deps.Service
	// Rollout past wijzigingen toe met cluster.apply, zoals herstel.
	Rollout *rollout.Service
	// GitOps leest clusters uit een Git-repository en plant wijzigingen.
	GitOps *gitops.Service
	// Assistant beantwoordt vragen met de Anthropic API; de server geeft
	// hem zijn tools.
	Assistant *assistant.Service
	// Risk rekent de health score.
	Risk *risk.Service
	// Topo leest de infrastructuur voor de wat-als.
	Topo *topo.Service
	// Docs schrijft en bewaart de documentatie.
	Docs *docs.Service
	// Reports maakt de rapporten op /rapporten.
	Reports *reports.Service
	// Kube praat met de Kubernetes-clusters via de kube-brug.
	Kube *kube.Service
	// KubeNodes haalt workers weg uit een Kubernetes-cluster.
	KubeNodes *kubenodes.Service
	// Databases leest de MariaDB- en PostgreSQL-servers op de nodes.
	Databases *databases.Service
	Cronjobs  *cronjobs.Service
	// Heal is Zelfherstel: problemen met de databases vaststellen en
	// herstellen.
	Heal *heal.Service
	// Components zet een database op de nodes van een cluster.
	Components *components.Service
	// Upgrades werkt de agents bij.
	Upgrades *agentupgrade.Service
	// AgentConf bepaalt het adres voor agents en zet agents om.
	AgentConf *agentconf.Service
	// SelfHost: ClusterForge zelf bijwerken en verhuizen (fase 45).
	SelfHost *selfhost.Service
	// Replace: losse installatie vervangen en later opruimen (fase 48).
	Replace *replace.Service
	// MailRelay: de Postfix-relayclusters (testlijst 3, N30).
	MailRelay *mailrelay.Service
	// Updates en Commands werken de nodes bij en draaien eigen commando's
	// (fase 10).
	Updates  *updates.Service
	Commands *commands.Service
	// CrowdSec beheert CrowdSec op de nodes (fase 14).
	CrowdSec *crowdsec.Service
	// Notify stuurt de meldingen van ClusterForge; nil zet ze uit.
	Notify *notify.Service
	// Archive archiveert oude maanden van het logboek; nil zet het uit.
	Archive *eventarchive.Service
	// Seal legt de hashketen over het logboek (backlog 75); nil zet het uit.
	Seal *eventseal.Service
	// Disk bewaakt de schijfruimte en ruimt veilig op (fase 41).
	Disk *diskwatch.Service
	// Upkeep: automatisch onderhoud door de agents (fase 46).
	Upkeep *upkeep.Service
	// ZabbixAgents zet zabbix-agent2 met een eigen PSK op de nodes.
	ZabbixAgents *zabbixagent.Service
	// ZabbixMon leest de Zabbix-API voor de dashboards (fase 33).
	ZabbixMon *zabbixmon.Service
	// SOC is het beveiligingsoverzicht (fase 25).
	SOC *soc.Service
	// Security is de kwetsbaarheids- en verhardingsmodule (fase 27).
	Security *security.Service
	// Stacks beheert de Docker-stacks van de clusters (fase 21).
	Stacks *stacks.Service
	// Logs leest de logs op de nodes (fase 23).
	Logs *logs.Service
	// Firewall beheert ufw op de nodes (fase 16).
	Firewall *firewall.Service
	PVEHosts *pvehost.Service
	// Capacity is de capaciteitsplanning (backlog 4).
	Capacity *capacity.Service
	// Syslog stuurt het logboek door naar syslog (backlog 27).
	Syslog *syslogfwd.Service
	// HAProxy bewaakt de backends van HAProxy (backlog 30).
	HAProxy *haproxymon.Service
	// PBS beheert de Proxmox Backup Servers (fase 32).
	PBS *pbs.Service
	// TrueNAS beheert TrueNAS SCALE (fase 37).
	TrueNAS *truenas.Service
	// AIVerslag koppelt met AI-verslag (fase 38).
	AIVerslag *aiverslag.Service
	// OPNsense beheert de OPNsense-firewalls (fase 34).
	OPNsense *opnsense.Service
	// Publish beheert NPM en Authentik (fase 35).
	Publish *publish.Service
	// Docker is Docker zoals Portainer (fase 28).
	Docker *dockerhost.Service
	// Box versleutelt geheimen in de database (CF_MASTER_KEY); mag nil zijn.
	Box     *secrets.Box
	Version string
}

// Flush schrijft weg wat de server nog in het geheugen telt (backlog 102);
// main roept het op na het stoppen van de HTTP-server.
func (s *Server) Flush(ctx context.Context) error {
	if s.tokenUsage == nil {
		return nil
	}
	return s.tokenUsage.flush(ctx, s.pool)
}

func New(d Deps) *Server {
	ev := events.NewWriter(store.New(d.Pool), d.Log)
	inv := inventory.NewService(d.Pool, ev)
	inv.Disconnect = d.Bus.Disconnect
	s := &Server{
		attnTTL:      d.AttentionCache,
		cfg:          d.Config,
		log:          d.Log,
		pool:         d.Pool,
		q:            store.New(d.Pool),
		ev:           ev,
		auth:         d.Auth,
		audit:        audit.NewService(store.New(d.Pool)),
		inv:          inv,
		agents:       agents.NewService(d.Pool, ev, d.Bus),
		bus:          d.Bus,
		hub:          d.Hub,
		metrics:      metrics.NewClient(d.Config.VictoriaMetricsURL),
		pve:          d.Proxmox,
		jobs:         d.Jobs,
		life:         d.Lifecycle,
		deploy:       d.Deploy,
		backups:      d.Backups,
		drift:        d.Drift,
		failover:     d.Failover,
		disaster:     d.Disaster,
		deps:         d.Deps,
		rollout:      d.Rollout,
		git:          d.GitOps,
		version:      d.Version,
		upgrades:     d.Upgrades,
		agentConf:    d.AgentConf,
		selfHost:     d.SelfHost,
		replace:      d.Replace,
		mailrelay:    d.MailRelay,
		updates:      d.Updates,
		commands:     d.Commands,
		crowdsec:     d.CrowdSec,
		notify:       d.Notify,
		archive:      d.Archive,
		seal:         d.Seal,
		disk:         d.Disk,
		upkeep:       d.Upkeep,
		zabbixAgents: d.ZabbixAgents,
		zabbixMon:    d.ZabbixMon,
		soc:          d.SOC,
		stacks:       d.Stacks,
		logs:         d.Logs,
		firewall:     d.Firewall,
		security:     d.Security,
		pvehosts:     d.PVEHosts,
		capacity:     d.Capacity,
		syslog:       d.Syslog,
		haproxy:      d.HAProxy,
		pbs:          d.PBS,
		truenas:      d.TrueNAS,
		aiverslag:    d.AIVerslag,
		opnsense:     d.OPNsense,
		publish:      d.Publish,
		docker:       d.Docker,
		recipes:      recipes.NewService(d.Pool, ev),
		box:          d.Box,
		// 10 pogingen direct, daarna één per 6 seconden per IP-adres.
		loginLimiter: newIPLimiter(6*time.Second, 10),
		// 60 aanvragen direct, daarna twee per seconde per API-token.
		tokenLimiter:      newIPLimiter(time.Second/2, 60),
		tokenLimiterHigh:  newIPLimiter(time.Second/10, 300),
		tokenLimited:      newHourCounter(),
		tokenUsage:        newTokenUsage(),
		importLimiter:     newIPLimiter(time.Second, 30),
		importLimiterHigh: newIPLimiter(time.Second/10, 300),
		routes:            newRouteStats(),
		loginTimeout:      20 * time.Second,
		sessionTimeout:    10 * time.Second,
		enrollLimiter:     newIPLimiter(6*time.Second, 20),
		// 5 aanvragen direct, daarna één per 20 seconden per IP-adres.
		recoveryLimiter: newIPLimiter(20*time.Second, 5),
		throttle:        events.NewThrottle(ev),
		assistant:       d.Assistant,
		risk:            d.Risk,
		topo:            d.Topo,
		docs:            d.Docs,
		reports:         d.Reports,
		kube:            d.Kube,
		databases:       d.Databases,
		cronjobs:        d.Cronjobs,
		heal:            d.Heal,
		components:      d.Components,
		kubeNodes:       d.KubeNodes,
	}
	s.resources = resources.NewService(d.Pool, ev)
	s.resources.Metrics = s.metrics
	if d.PVEHosts != nil {
		s.resources.PVE = d.PVEHosts
	}
	if d.Docker != nil {
		s.resources.Docker = d.Docker
	}
	s.assistant.Tools = slices.Concat(s.assistantTools(), s.kubeTools(), s.databaseTools(), s.cronTools(), s.healTools())
	s.lessons = kubelessons.New(s.kube, s.q)
	// Backlog 19: het dagoverzicht van de meldingen leest Wat moet ik doen.
	if d.Notify != nil {
		d.Notify.SetDaily(s.dailyDigest)
		// Backlog 26: de weekmelding leest het weekrapport.
		d.Notify.SetWeekly(s.weeklyDigest)
		// Backlog 50: herinnering als iets rood blijft.
		d.Notify.SetRemind(s.attentionRemind)
	}
	return s
}

func (s *Server) Handler() http.Handler {
	r := chi.NewRouter()
	if s.cfg.TrustProxyHeaders {
		r.Use(forwardedClientIP)
	}
	r.Use(middleware.Recoverer)
	r.Use(requestLogger(s.log))
	r.Use(s.routes.middleware)
	r.Use(securityHeaders)

	r.Route("/api/v1", func(api chi.Router) {
		api.Use(middleware.NoCache)
		api.Use(s.clearAttentionOnWrite)
		// De console (fase 26 M7) is een websocket, buiten de OpenAPI.
		api.With(s.requireSession).Get("/pve/console/{session}", s.pveConsoleSocket)
		// Homepage-apps (fase 36), buiten de OpenAPI.
		api.With(s.requireSession).Get("/home-apps", s.listHomeApps)
		api.With(s.requireSession).Post("/home-apps/override", s.saveHomeAppOverride)
		api.With(s.requireSession).Post("/home-apps/doubt", s.decideHomeAppDoubt)
		// TrueNAS (fase 37), buiten de OpenAPI.
		api.With(s.requireSession).Get("/truenas", s.listTrueNAS)
		api.With(s.requireSession).Get("/truenas/{node}/overview", s.trueNASOverview)
		api.With(s.requireSession).Get("/truenas/{node}/api", s.trueNASGet)
		api.With(s.requireSession).Post("/truenas/{node}/call", s.trueNASCall)
		// AI-verslag (fase 38), buiten de OpenAPI.
		api.With(s.requireSession).Get("/aiverslag", s.listAIV)
		api.With(s.requireSession).Get("/aiverslag/summary", s.aivSummary)
		api.With(s.requireSession).Get("/aiverslag/{node}/overview", s.aivOverview)
		api.With(s.requireSession).Get("/aiverslag/{node}/api", s.aivGet)
		api.With(s.requireSession).Post("/aiverslag/{node}/call", s.aivCall)
		api.With(s.requireSession).Post("/aiverslag/{node}/install", s.aivInstall)
		// ClusterForge zelf (fase 45), buiten de OpenAPI.
		api.With(s.requireSession).Get("/self", s.selfInfo)
		api.With(s.requireSession).Get("/self/metrics-import", s.selfMetricsImport)
		api.With(s.requireSession).Post("/self/check-image", s.selfCheckImage)
		api.With(s.requireSession).Post("/self/update", s.selfUpdate)
		api.With(s.requireSession).Post("/self/move", s.selfMove)
		// Vervangen en opruimen, voorstellen naar het VIP (fase 48), buiten de OpenAPI.
		api.With(s.requireSession).Get("/replacements", s.listReplacements)
		api.With(s.requireSession).Post("/replacements", s.createReplacement)
		api.With(s.requireSession).Put("/replacements/{id}", s.keepReplacement)
		api.With(s.requireSession).Post("/replacements/{id}/hosts", s.moveReplacementHosts)
		api.With(s.requireSession).Post("/replacements/{id}/cleanup", s.cleanupReplacement)
		api.With(s.requireSession).Get("/vip-advice", s.vipAdvice)
		api.With(s.requireSession).Get("/deploy/failed/{id}", s.getFailedDeploy)
		api.With(s.requireSession).Post("/deploy/failed/{id}/cleanup", s.cleanupFailedDeploy)
		api.With(s.requireSession).Get("/deploy/network", s.deployNetwork)
		api.With(s.requireSession).Post("/clusters/{clusterId}/params/reveal", s.revealParam)
		// Automatisch onderhoud (fase 46), buiten de OpenAPI.
		api.With(s.requireSession).Get("/upkeep", s.upkeepOverview)
		api.With(s.requireSession).Get("/auto-changes", s.autoChanges)
		api.With(s.requireSession).Get("/auto-brakes", s.listAutoBrakes)
		api.With(s.requireSession).Post("/auto-brakes/resume", s.resumeAutoBrake)
		api.With(s.requireSession).Get("/pbs-orphans", s.pbsOrphans)
		api.With(s.requireSession).Get("/runbook-steps", s.runbookSteps)
		// Backlog 37: dag- of weekoverzicht meteen sturen.
		api.With(s.requireSession).Post("/notify/send-now", s.sendNotifyNow)
		api.With(s.requireSession).Get("/settings/syslog", s.getSyslog)
		api.With(s.requireSession).Get("/auth/login-blocks", s.listLoginBlocks)
		api.With(s.requireSession).Post("/auth/login-blocks/unblock", s.unblockLogin)
		api.With(s.requireSession).Put("/settings/syslog", s.putSyslog)
		api.With(s.requireSession).Post("/settings/syslog/test", s.testSyslog)
		api.With(s.requireSession).Post("/security/import-tokens/{tokenId}/rotate", s.rotateImportToken)
		api.With(s.requireSession).Get("/attention/snoozes", s.listAttentionSnoozes)
		api.With(s.requireSession).Post("/attention/snoozes", s.snoozeAttention)
		api.With(s.requireSession).Delete("/attention/snoozes/{itemId}", s.unsnoozeAttention)
		api.With(s.requireSession).Get("/week-report", s.getWeekReport)
		api.With(s.requireSession).Get("/update-snapshots", s.listUpdateSnapshots)
		api.With(s.requireSession).Get("/capacity", s.getCapacity)
		api.With(s.requireSession).Get("/zabbix-problem", s.zabbixProblem)
		api.With(s.requireSession).Post("/zabbix-problem/escalate", s.zabbixEscalate)
		api.With(s.requireSession).Put("/capacity/settings", s.setCapacitySettings)
		api.With(s.requireSession).Post("/update-snapshots/delete", s.deleteUpdateSnapshots)
		api.With(s.requireSession).Get("/game-modes", s.gameModes)
		api.With(s.requireSession).Get("/backup-plan", s.backupPlan)
		api.With(s.requireSession).Get("/disk-wear", s.diskWear)
		api.With(s.requireSession).Get("/game-mode", s.gameModeView)
		api.With(s.requireSession).Post("/game-mode/start", s.gameModeStart)
		api.With(s.requireSession).Post("/game-mode/end", s.gameModeEnd)
		api.With(s.requireSession).Post("/pbs-orphans/delete", s.pbsDeleteOrphans)
		api.With(s.requireSession).Get("/week", s.getWeek)
		api.With(s.requireSession).Get("/clusters/{clusterId}/mailrelay", s.mailrelayStatus)
		api.With(s.requireSession).Post("/clusters/{clusterId}/mailrelay/testmail", s.mailrelayTestMail)
		api.With(s.requireSession).Get("/resources", s.resourcesList)
		api.With(s.requireSession).Post("/resources/apply", s.resourcesApply)
		api.With(s.requireSession).Get("/resources/settings", s.resourcesSettingsGet)
		api.With(s.requireSession).Put("/resources/settings", s.resourcesSettingsPut)
		api.With(s.requireSession).Get("/nodes/{nodeId}/pentest", s.pentestGet)
		api.With(s.requireSession).Put("/nodes/{nodeId}/pentest", s.pentestSet)
		// Pentest-inventaris voor de orchestrator, achter een los alleen-lezen
		// API-token (cfa_) i.p.v. de sessiecookie of de cfi_-importsleutel.
		// Least-privilege: enkel lezen (requireAPIToken dwingt GET-only af),
		// apart in te trekken, los van de import/schrijfsleutel. De scope
		// 'pentest' is verplicht (allowUnscoped=false): zo kan geen enkel
		// ongescoped of dashboard-token de inventaris lezen.
		api.With(s.requireAPIToken, s.requireScope("pentest", false)).Get("/pentest/nodes", s.pentestNodesAPI)
		// Backlog 45: metrics van ClusterForge zelf voor een scraper; enkel
		// met de scope 'metrics' (ook een ongescoped token mag niet).
		api.With(s.requireAPIToken, s.requireScope("metrics", false)).Get("/metrics", s.promMetrics)
		api.With(s.requireSession).Get("/upkeep/history", s.upkeepHistory)
		api.With(s.requireSession).Put("/upkeep/scopes/{scope}", s.upkeepSetPolicy)
		api.With(s.requireSession).Post("/upkeep/scopes/{scope}/start", s.upkeepStart)
		gen.HandlerWithOptions(s, gen.ChiServerOptions{
			BaseRouter:  api,
			Middlewares: []gen.MiddlewareFunc{s.requireSession},
			ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
				writeError(w, http.StatusBadRequest, "bad_request", err.Error())
			},
		})
		api.NotFound(func(w http.ResponseWriter, r *http.Request) {
			writeError(w, http.StatusNotFound, "not_found", "onbekend endpoint")
		})
		api.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "methode niet toegestaan")
		})
	})
	r.Route(importBase, func(api chi.Router) {
		api.Use(middleware.NoCache)
		api.Post("/nmap", s.importNmap)
		api.Get("/runs", s.importRuns)
		api.Get("/runs/{runId}", s.importRun)
		api.Get("/nodes", s.importNodes)
		api.Post("/findings", s.importFindings)
	})
	r.Route(dashboardBase, func(api chi.Router) {
		api.Use(middleware.NoCache)
		s.dashboardRoutes(api)
	})
	// Zonder middleware.NoCache: die wist If-None-Match, en de homepage
	// vraagt de indeling met een ETag. Cache-Control: no-store zet
	// requireAPIToken zelf.
	r.Route(dashboardV2Base, func(api chi.Router) {
		s.dashboardV2Routes(api)
	})
	// De nieuwe VIP-node haalt hier bij een verhuizing (fase 45) de dump en
	// de hoofdsleutel, met de eenmalige sleutel van de taak.
	r.Get("/selfexport/{token}/{what}", s.selfExport)
	r.Get("/install/agent.sh", agentdist.InstallScript)
	r.Get("/install/golden-image.sh", agentdist.GoldenImageScript)
	r.Get("/install/ct-template.sh", agentdist.CTTemplateScript)
	r.Get("/downloads/*", agentdist.Downloads(s.cfg.AgentDir))
	r.Head("/downloads/*", agentdist.Downloads(s.cfg.AgentDir))
	r.Handle("/*", webui.Handler())
	return r
}
