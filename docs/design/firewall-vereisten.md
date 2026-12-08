# Firewall-vereisten per app (plugin `firewallvereisten`, 7/12)

Vraag van Jonas: "laat je firewall-aanpassingen ook aan ClusterForge weten zodat alles werkt bij uitrol". Elke rol declareert wat hij op de firewall nodig heeft; ClusterForge toont het verschil met OPNsense en zet het na bevestiging.

## Plan (kort)

1. **Spec**: blok `network:` per rol in `template.yaml` (`internal/templates/network.go`). Het raakt de nodes niet; een cluster op een oudere templateversie leest het blok van de nieuwste versie met die rol.
   ```yaml
   network:
     egress_fqdn: [api.rustdesk.com]          # TCP 80/443 (of egress_fqdn_ports)
     egress_nets: [140.82.112.0/20]           # vaste reeksen: FQDN-valkuil
     egress_fqdn_ports: [443]
     egress_ports: [{proto: tcp, port: 587, to: smtp-relay.brevo.com}]
     ingress_lan: [{proto: udp, port: "{{ .params.moonlight_udp_min }}-{{ .params.moonlight_udp_max }}", when: "{{ .params.moonlight }}"}]
     wan_forward: [{proto: udp, port: 49160-49200, note: TURN-relay}]
     publish_npm: [{port: 8086}]
   ```
   Velden mogen `{{ .params.x }}` gebruiken; `when` laat een regel weg als hij niet `true` is.
2. **Extra vereisten per cluster** (clusterpagina, kaart Firewall-vereisten): dezelfde YAML per rol of `*`, voor clusters zonder template of iets wat de template niet weet.
3. **Instellingen** (OPNsense → Vereisten per app): basis overnemen uit een bestaande alias (standaard `CT_basis_extern`: bij elke controle komen haar adressen, netten, geneste aliassen en namen in de basis, zodat roterende IP's zoals Docker Hub op AWS maar op één plek staan), LAN-bron (standaard alias `Prive_netten`), beschermde netten (standaard `192.168.90.0/24`), poorten die nooit van WAN doorgestuurd worden, de basis (zoals `CT_basis_extern`: CrowdSec, ClamAV, GitHub + `GitHub_netten`, ghcr, Docker Hub, lscr, quay, pypi, npm + Cloudflare-reeks) en melden in Aandacht nodig.
4. **Voorbeeld en checklist**: per firewall vergelijkt de plugin de vereisten van elk cluster met nodes achter die firewall met wat er staat (aliassen, `firewall/filter`, `firewall/d_nat`). Elk punt is `ok`, `nieuw`, `bijwerken`, `weghalen` (alleen op keuze), `niet nodig/niet toegestaan` of `zelf doen`. De checklist (Markdown) is het alternatief voor wie de firewall zelf bijwerkt.
5. **Toepassen**: gekozen punten (plus de aliassen die ze nodig hebben) gaan als één `opnsense.change`: herstelpunt, terugdraaitimer, proeven, sync naar de backup, naam van het cluster overtikken, op prod code of wachtwoord. Auditlog `netreqs.applied` naast `opnsense.change_requested`.
6. **Lus** elke 30 minuten: telt wat ontbreekt per cluster → Aandacht nodig ("N firewall-vereisten ontbreken op …").

## Wat er op de firewall komt

- Alias `cfr_<cluster>_<rol>` (host): nodes + VIP's. Bron van uitgaande regels.
- Uitgaand: alias `cfr_<cluster>_<rol>_ext` (namen) en `…_ext_net` (vaste reeksen), elk een pass-regel TCP 80/443 op de interface van de nodes. `egress_ports` naar een FQDN krijgt alias `cfr_f_<naam>`. Doel in hetzelfde net als de nodes: geen regel nodig.
- `ingress_lan`: `from` is een net, een alias of `role:<rol>` (de nodes van een andere rol van hetzelfde cluster, regel alleen op hun interface). Anders pass van de LAN-bron naar het VIP (of de nodes) op alle interfaces behalve WAN, de beschermde en die van het doel zelf.
- `wan_forward`: port forward op WAN (`wanip` → VIP, lokale poort = beginpoort) plus een pass-regel op WAN naar het VIP.
- `publish_npm`: pass van `cfr_npm` (nodes + VIP van het NPM-cluster) naar het VIP op de interface van NPM; zonder NPM-cluster in ClusterForge een checklistpunt voor `Nginx_backend_hosts`/`Nginx_backend_poorten`.
- Poortbereiken altijd via een poortalias `cfr_p_<lo>_<hi>` (`lo:hi`), want het bereikformaat in de MVC-velden verschilt per versie.

## Nooit aanraken

- Alleen pass-regels; alleen eigen objecten (alias `cfr_…`, omschrijving `cf-req:<sleutel> <vingerafdruk> …`). Vreemde regels, anti-lockout en de `cf_`-aliassen van het automatisch beheer blijven buiten beeld. `cfr_` is bewust geen `cf_`: Automatisch stelt onbekende `cf_`-aliassen voor om weg te halen.
- Geen regels op een interface met een beschermd net (VLAN 90), geen forward naar een beschermd adres, geen forward van 22, 53, 80, 443, 4222, 8006, 8007, 8080, 8443, 10050, 10051 (instelbaar).
- Clusters met firewalls, Proxmox-hosts of TrueNAS en het ClusterForge-cluster zelf slaat de plugin over.
- API-sleutel: de wijzigingen lopen via de agent op OPNsense (gebruiker `clusterforge`, fase 34). Wie die sleutel wil beperken: Firewall: Alias: Edit, Firewall: Rules (automation/MVC), Firewall: NAT: Destination NAT, plus wat de OPNsense-module verder gebruikt (lezen, revisies, configsync).

## Bekende vereisten (stand 7/12)

| Template / rol | Vereisten |
|---|---|
| media-platform / node | uitgaand TCP 80/443 any, TCP/UDP 1024-65535 any (met Mediabeheer), TCP 11434 → 192.168.10.151 (zelfde net: geen regel); WAN 6881 tcp/udp (met Mediabeheer), TURN 3478 tcp/udp + 49160-49200 udp → VIP (met parameter turn); LAN TCP 22000 → VIP (Syncthing); NPM → VIP:80 (Browser; TCP 3000 blijft lokaal) |
| media-platform / camera | medianodes (`from: role:node`) → opnemer TCP 8640 (`camera_port`, target nodes); uitgaand TCP 80/443 naar alias CT_domotica_extern; RTSP/ONVIF binnen VLAN 30 en DNS/NTP via de gateway: geen eigen regel |
| rustdesk 1.1.0 (Remote & Gaming) / node | api.rustdesk.com; WAN 21115-21117/tcp, 21116/udp, 21118-21119/tcp; LAN Moonlight Web tcp 8080 + udp 40000-40100 (params, alleen met Moonlight) |
| homepage / node | TCP 443 naar api.open-meteo.com, geocoding-api.open-meteo.com, html.duckduckgo.com, lite.duckduckgo.com, www.bing.com, www.mojeek.com, internetdb.shodan.io (Blootstelling WAN), en voor de 7 beveiligingsplugins cti.api.crowdsec.net, api.abuseipdb.com, api.greynoise.io, www.cisa.gov, api.first.org, threatfox/urlhaus-api/feodotracker.abuse.ch, www.spamhaus.org, check.torproject.org, crt.sh, rdap.org, rdap.dns.be; TCP 8080 naar de CrowdSec-LAPI (parameter crowdsec_lapi, leeg = geen regel) |
| postfix-relay / relay | ntfy.sh, fcm/oauth2.googleapis.com; TCP 587 → smtp-relay.brevo.com; LAN tcp 25/80/443 → VIP |
| nginx-proxy-manager / node | acme-v02.api.letsencrypt.org, r10/r11.o.lencr.org |
| authentik / node | goauthentik.io, version.goauthentik.io; LDAP 3389/6636 vanaf 192.168.10.0/24 |
| home-assistant / node | api.met.no, HA alerts/version, HACS, radio-browser; any → 192.168.30.0/24 (Domotica); NPM-poort |

Niet-CF-systemen (P1-meter, Proxmox-nodes, PBS/TrueNAS, pentest-sandbox, AI-box) staan bewust niet in de plugin: beheertoegang of geen CF-cluster.
