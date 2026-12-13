# Runbook: het mediaplatform in het cluster (template media-platform)

Voor storingen op de nodes van het mediaplatform. Alle commando's draaien als
root op een node. `platform-ctl.sh` staat in `/usr/local/lib/clusterforge/`.
Draai **nooit** `install.sh` van het platform op een clusternode: dat start
een losse single met oude data.

## Eerst: waar staat wat?

```sh
platform-ctl.sh status          # deze node: mount, SeaweedFS, VIP, platform, waakhond
ip -o addr show | grep secondary # welke VIP's hier staan (app en database)
journalctl -u keepalived -n 50   # VIP-wissels, check-fouten, verfris, waakhond
```

Het platform draait alleen op de node met het VIP van de app. De database
heeft een eigen VIP. Dat kan op een andere node staan, en dat is normaal.

## 504 of de site hangt

1. Kijk op de node met het VIP van de app naar `platform-ctl.sh status`.
2. Staat **Waakhond van de app** op amber, dan faalt `/health` al een tijd.
   Na 60 s geeft keepalived het VIP af en start een andere node het platform.
   Gebeurt dat niet, kijk dan in `journalctl -u keepalived` (zoek op `/health`).
3. Hangt de mount (`Bestanden gemount` FOUT, of `ls /srv/platform-data`
   blijft hangen): draai `platform-ctl.sh verfris`. Dat stopt het platform,
   herstart weed mount en start het platform weer. Het duurt ongeveer een
   halve minuut.
4. Is de database weg (`pg_isready -h <db-vip>` faalt), dan helpt een ander
   VIP niet. De waakhond verhuist dan ook niets. Herstel eerst de database in
   ClusterForge (Databases).

## Geheugen van weed mount

- `platform-ctl.sh geheugen` toont de RSS, anon, swap en cache van de mount en
  de grens. Boven 1,5 GB (anon plus swap) herstart `check` de mount zelf,
  netjes en hoogstens eens per 30 minuten (**verfris**). De laatste verfris
  staat in `status`.
- MemoryMax is 2G, zonder swap. Toont `status` **Geheugengrens op de mount:
  geen**, dan heeft de CT geen memory-controller en werkt alleen de verfris.
- **Oorzaak zoeken**: `platform-ctl.sh mount-debug aan`. Dat zet een
  nftables-regel (poort 6061 alleen via `lo`) en herstart de mount met pprof.
  Wacht tot hij gegroeid is en draai dan `platform-ctl.sh geheugen`: dat toont
  de heap per functie van SeaweedFS en bewaart de profielen in
  `/var/log/cf-platform-heap/`. Zet het daarna uit met
  `platform-ctl.sh mount-debug uit`. Zolang het aanstaat, waarschuwt `status`.

## Back-up van een CT (vzdump) loopt vast

De hook `/usr/local/bin/vzdump-media-platform.sh` op de Proxmox-host maakt de
mount los voor de snapshot (`platform-ctl.sh backup-pauze`) en daarna weer vast
(`backup-hervat`). Er staat maar één node tegelijk los.

- Staat de hook niet in `/etc/vzdump.conf` (`script: ...`), dan bevriest
  vzdump op de FUSE-mount. Zet hem er dan in, zoals in
  `deploy/proxmox/vzdump-media-platform.sh` staat.
- Blijft een node los na een afgebroken back-up: `platform-ctl.sh backup-hervat`.
  Na 6 uur hervat een timer (`cf-platform-backup-hervat`) het ook zelf.

## Cronjobs en syncs falen (`cf-cron@...` rood)

```sh
systemctl --failed --no-legend 'cf-cron@*'
journalctl -u 'cf-cron@<id>' -n 60   # oorzaak per doel en de laatste uitvoer
ls -1t /var/lib/clusterforge/cron/output/<id>/ | head
```

- Exit **12**: rsync brak af. Meestal weigerde het doel of faalde rsync daar.
- Exit **255**: ssh naar het doel lukte niet (hostsleutel, sleutel of netwerk).
- Jobs met `run_on: vip` draaien alleen op de node met het VIP van de app,
  niet op die met het VIP van de database.
- Een rode unit van een weggehaalde job: `systemctl reset-failed 'cf-cron@<id>.service'`.

## Een node komt na een herstart niet terug

- De CT start mee met de host (onboot). ClusterForge zet dat bij elke uitrol.
- `systemctl status cf-platform-mount` wacht op de filer, en de filer wacht
  op PostgreSQL. Staat de database in ClusterForge op groen, dan komt de mount
  vanzelf.
- Het platform start pas op de node met het VIP, nadat de mount er is.

## Het platform komt na een herstart van het cluster niet gezond op

Zo hoort het te lopen (sinds de test van 30-11):

1. `cf-platform` op de VIP-node wacht eerst tot de database verbindingen
   aanneemt, hoogstens 5 min (`journalctl -u cf-platform`: "Wachten op de
   database"). Lukt het niet, dan stopt hij met een fout en probeert systemd
   het na 10 s opnieuw.
2. Daarna start compose de app. `platform-ctl.sh status` toont **Start van de
   app** (amber) zolang `/health` nog niet antwoordt.
3. Stopt de container van de app (`docker ps -a`, `cf-platform-platform-1`
   staat op Exited), of antwoordt `/health` 15 min na de start nog niet, dan
   start check het platform op deze node opnieuw. Dat gebeurt hoogstens 2 keer.
   Daarna geeft de node het VIP af en probeert een andere node het. Is de
   database weg, dan telt dat niet mee en wacht hij gewoon.
4. In de log: `journalctl -u keepalived | grep -i 'opnieuw starten'`.

Komt hij ook dan niet op, kijk dan naar `docker logs cf-platform-platform-1`
op de VIP-node: daar staat waarom de app stopt of blijft hangen.

## Het platform start niet: `platform-ctl.sh up` hangt op de mount

- Zit een volume van SeaweedFS vast (een volumeserver op een andere node
  antwoordt niet), dan blijft lezen van bestanden op `/srv/platform-data`
  hangen. Up leest daarom bij het starten niets meer van de plaatsnamen
  (`geo/`): het kijkt alleen de grootte na, hoogstens 20 s, en doet de
  sha256 op de achtergrond, hoogstens 15 minuten.
- De uitkomst staat in `/var/lib/cf-platform/geo-stand` (`klaar`, `vast` of
  `fout`) en wat die run zei in `/var/lib/cf-platform/geo-controle.log`;
  `platform-ctl.sh status` toont het bij "Plaatsnamen".
- `vast`: kijk welk volume niet antwoordt (`weed shell`, `volume.list`, of
  `systemctl status cf-seaweedfs` op elke node). Is het volume terug:
  `platform-ctl.sh geo` (of `systemctl restart cf-platform`).

## De NAS-share (NAS-sync en bibliotheken op de NAS)

Optioneel en standaard uit (Specificatie → **NAS-share (map in de CT)**, leeg = uit). Alleen met
een platformversie met `compose.nas.yaml`. Uitleg van de sync zelf: `docs/runbooks/nas-sync.md`
in de repo van het platform.

1. Op TrueNAS: een dataset met een NFS-export naar de drie Proxmox-hosts, **Mapall User/Group**
   op uid/gid 10001.
2. Op elke Proxmox-host: de export mounten (bijv. `/mnt/nas-platform` in `/etc/fstab`, met
   `soft,timeo=150,retrans=3,_netdev`) en als mountpoint aan de CT geven, op hetzelfde pad in
   elke CT: `pct set <ct> -mp1 /mnt/nas-platform,mp=/mnt/nas/platform`. Een unprivileged CT
   kan zelf geen NFS mounten.
3. In ClusterForge: Wijzigen… → **NAS-share** `/mnt/nas/platform` → Toepassen. De app op de
   VIP-node krijgt de share als `/nas` (`PLATFORM_NAS_DIR=/nas`); de mediaworker en de analyse
   hebben hem niet nodig.
4. `platform-ctl.sh status` toont **NAS-share**: `gemount`. Ontbreekt de map bij de start, dan
   start de app zonder `/nas` (journal: "start zonder /nas"); mount de share en draai
   `systemctl restart cf-platform` op de VIP-node.

## Virusscan (ClamAV)

Voor de plugin Virusscan van het platform (docs/virusscan.md daar). Zet de parameter
**Virusscan (ClamAV)** aan en klik op Toepassen: elke node krijgt clamav-daemon van Debian
(`platform-ctl.sh virusscan`), met hoogstens 1,5 GB geheugen, op TCP 3310 alleen op `127.0.0.1`
en `docker0`. De app vindt hem als `clamav` (host-gateway), dus het ClamAV-adres in de plugin
blijft `clamav`. Na een failover gebruikt de app de clamd van zijn nieuwe node.

- Na de eerste keer duurt het enkele minuten tot freshclam de definities heeft; tot dan staat
  clamd in de plugin op "onbereikbaar" en wacht de scan (er wordt niets overgeslagen).
- Nakijken op een node: `systemctl status clamav-daemon`, `ss -ltn | grep 3310`.
- Uit: de parameter uit en Toepassen. clamd en freshclam stoppen; de definities blijven staan.

## Webpoort alleen vanaf NPM en NAS-poorten beperken (security 13/12)

De pentest van 13/12 vond de app over gewone http op het VIP. TLS eindigt bij
Nginx Proxy Manager; daarachter hoort alleen NPM de app te bereiken.

- Zet bij het cluster de parameter **Webpoort alleen vanaf** (`web_alleen_van`)
  op de adressen van NPM, komma-gescheiden (bijv. de drie NPM-nodes). Voeg ook
  toe wat de app zonder NPM aanspreekt: Home Assistant, de server van
  ClusterForge (publicatiescan). De nodes van het cluster, de VIP's en de
  containers mogen altijd.
- Docker publiceert 80/443 buiten ufw om. Daarom zet `platform-ctl.sh up` op de
  node met het VIP een eigen nftables-tabel `inet cf_platform_web`; `check`
  zet hem terug als hij weg is (herstart van de CT, flush van de firewall).
- Leeg = uit: de tabel verdwijnt bij de volgende start en de app is weer voor
  iedereen open.
- Nakijken: `platform-ctl.sh webfilter` (zet hem en toont de bronnen),
  `nft list table inet cf_platform_web` (de teller bij `drop` toont geweigerde
  pogingen).
- Toestellen in het LAN die de app rechtstreeks op het VIP gebruikten (apps,
  tv), gaan dan via het domein van NPM. Zet je toch een LAN-net in de lijst,
  dan blijft http zonder TLS voor dat net open.

### NAS-poorten (ronde 2 van de pentest)

De NAS-plugins van de app (portmapper 111, SMB 445, NFS 2049, SFTP 2222, FTP 2121
en 30000-30009) publiceert Docker ook buiten ufw om, op elke node. Zet
**NAS-poorten alleen vanaf** (`nas_alleen_van`) op de toestellen die de shares
gebruiken (bijv. de pc's die SMB mounten, de Proxmox-host die NFS mount). Dezelfde
tabel `inet cf_platform_web` krijgt dan een keten `nas`; `check` zet hem op elke
node. Leeg = uit. Antwoorden op verbindingen die de node zelf opent (de NAS-share
als client) gaan altijd door.

### Printerpoorten

**Printerpoorten alleen vanaf** (`print_alleen_van`) doet hetzelfde voor de
printserver (IPP en AirPrint 631, LPD 515, raw 9100-9109): een keten `print` in
dezelfde tabel. Zet er de toestellen of netten in die printen. Printen via SMB
(445) valt onder de NAS-poorten. mDNS (5353/udp, AirPrint en Bonjour) blijft
open: dat komt alleen uit het eigen netwerksegment.

## Printserver (plugin printserver, 13/12)

CUPS met de drivers draait in een eigen container (`infra/printserver` van het
platform) naast de app, alleen op de node met het VIP. De app is de voordeur
(IPP/IPPS en AirPrint 631, LPD 515, raw 9100-9109, SMB-printshares via 445);
CUPS zelf luistert alleen op een socket. Zie `docs/printserver.md` van het
platform.

- Aanzetten: parameter **Printserver** aan en Toepassen. Elke node bouwt het
  image `cf-printserver:local` (`platform-ctl.sh printserver`; alleen opnieuw
  als `infra/printserver` verandert), en de node met het VIP herstart het
  platform met de container erbij. Daarna in de app: Beheer, Plugins,
  Printserver aan.
- Een poort al bezet door een andere dienst op de node (CUPS van Debian op 631,
  node_exporter op 9100): de app start zonder printserver (zie het log van
  `cf-platform` en `platform-ctl.sh status`). Zet die dienst uit en herstart het
  platform.
- Gestopt (een fout van CUPS): `status --stil` (elke minuut) zet hem terug; de
  rode check "Containers gezond" telt hem niet, hij heeft een eigen gele check.
- Updates van Ubuntu in het image: draaiboek "Printserver: image opnieuw
  bouwen" (`platform-ctl.sh printserver --opnieuw` op elke node); alleen de
  container van CUPS start opnieuw, de app niet.
- Na een failover zet de app de wachtrijen zelf opnieuw in CUPS van de nieuwe
  node (binnen enkele seconden); opdrachten die nog wachtten op de oude node,
  gaan verloren.
- mDNS gaat niet over VLAN's heen: toestellen in een ander VLAN zien de printers
  niet vanzelf (een mDNS-repeater op OPNsense, of het adres met de hand:
  `ipp://<VIP>:631/printers/<naam>`).
- Uit: de parameter uit en Toepassen. De container verdwijnt bij de volgende
  start van het platform; het image en de printers in de app blijven.

### Mediabeheer-UI's (ronde 3 van de pentest)

Prowlarr (9696) en Lidarr (8686) publiceert Docker ook op het LAN. Zet
**Mediabeheer-UI's alleen vanaf** (`beheer_alleen_van`) op de pc van de beheerder of het
beheer-VLAN; de app praat met ze over het Docker-netwerk en merkt er niets van. Keten
`beheer` in dezelfde tabel. qBittorrent 6881 blijft open (torrentverkeer). SeaweedFS en
PostgreSQL draaien in het hostnetwerk: die regelt ufw (klasse cluster).
