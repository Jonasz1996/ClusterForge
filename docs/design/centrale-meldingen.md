# Centrale meldingen (8/12)

Plan van Jonas (8/12), gedeeld met alle projecten. Transport: ntfy op het
Mailrelay-cluster (VIP 192.168.109.10), één kanaal (topic) per app.

## Rolverdeling: niets overlappend

| Wie | Meldt | Waar |
| --- | --- | --- |
| ClusterForge | alle infra: dienst up/down, schijf, back-ups, certificaten, updates, databasereplica's, ntfy zelf | kanaal van de app waar het over gaat; de rest op het kanaal voor de rest |
| Elke app | alleen eigen functionele zaken (mislukte import, scanresultaat, kluis-sync faalt …) | eigen kanaal, met eigen token (`/etc/clusterforge/ntfy.env`) |
| Zabbix | niets zelf; ClusterForge stuurt door wat het zelf niet ziet | via ClusterForge |

Een app meldt dus nooit "mijn database is weg" of "mijn dienst draait niet":
dat doet ClusterForge al.

## Probleem-ID en Opgelost (voor elke app)

Stuur een probleem met een vaste ID, zelf gekozen en gelijk voor hetzelfde
probleem (bijvoorbeeld `media-import-<bibliotheek>`):

```sh
curl -H "Authorization: Bearer $NTFY_TOKEN" -H "X-Sequence-ID: media-import-films" \
  -H "Title: Import van Films mislukt" -H "Priority: 4" \
  -d "Schijf niet gevonden" "$NTFY_URL/$NTFY_TOPIC"
# opgelost: zelfde ID, prioriteit 2, tag white_check_mark
curl -H "Authorization: Bearer $NTFY_TOKEN" -H "X-Sequence-ID: media-import-films" \
  -H "Title: Opgelost: Import van Films mislukt" -H "Priority: 2" -H "Tags: white_check_mark" \
  -d "Import gelukt na 12 min" "$NTFY_URL/$NTFY_TOPIC"
```

ntfy (2.16+) vervangt de melding met dezelfde sequence-ID op de gsm. Een
herhaling van een open probleem stuur je niet opnieuw (tel het zelf, of stuur
hoogstens om de paar uur een update met dezelfde ID). ClusterForge gebruikt
IDs die met `cf-` beginnen; een app kiest een eigen voorvoegsel.

Wie de berichten leest (media), herkent een probleem aan `sequence_id` in de
JSON van ntfy, en Opgelost aan de tag `white_check_mark` of de titel
`Opgelost: …`.

## Prioriteitentabel (alle apps)

| Prio | Betekenis | Voorbeelden |
| --- | --- | --- |
| 5 | dienst plat of dataverlies, ook 's nachts met geluid | dienst/cluster plat, MariaDB start niet, verbindingen op, SMART-fout |
| 4 | degraded of back-up mislukt | replica repliceert niet, crashlus, dump mislukt |
| 3 | waarschuwing | schijf slijt, nieuw login-adres, certificaat verloopt binnen een week |
| 2 | info, ook Opgelost | ClusterForge herstelde zelf iets, dagoverzicht |
| 1 | gelukt of ruis | back-up gelukt |

## Vangnet

- Ligt de app plat waarop de meldingen bekeken worden (instelling, standaard
  `media`) met prioriteit 5, dan stuurt ClusterForge het ook via mail (relay,
  eerst VIP, dan elke node). Opgelost volgt in dezelfde maildraad.
- ClusterForge controleert ntfy elke minuut (`/v1/health`); drie fouten na
  elkaar is een probleem van prioriteit 5, via mail en de andere kanalen.
- Weigert ntfy een melding van 4 of hoger (token, ACL), dan via mail.
- Wie ClusterForge zelf bewaakt: Zabbix (template ClusterForge). Dat is de
  enige Zabbix-actie die zelf een bericht mag sturen.

## Zabbix: opgaan of alleen wat ClusterForge niet ziet?

Keuze: **alleen wat ClusterForge niet ziet.** Zabbix gaat niet op in
ClusterForge. Het blijft de meetmotor voor SNMP-apparaten, switches, UPS,
hosts zonder agent, en op de nodes CPU, geheugen, netwerk en de
app-templates. Opgaan zou betekenen dat ClusterForge al die metingen,
triggers en historiek zelf moet doen: veel werk voor iets dat werkt, en dan
bewaakt niemand ClusterForge zelf meer.

- ClusterForge leest de open problemen van Zabbix (elke minuut) en stuurt
  vanaf de gekozen ernst (standaard gemiddeld) alleen wat het zelf niet
  meldt. Gedekt op een ClusterForge-node: agent/host onbereikbaar, schijf en
  inodes, systemd-diensten, MySQL/MariaDB/Galera/PostgreSQL/Patroni en
  replicatie, certificaten (op naam of tag `component: storage/availability`).
- Doorgestuurd krijgt een probleem dezelfde behandeling: kanaal van de app
  van de node (anders het kanaal voor de rest), prioriteit uit de ernst
  (ramp 5, hoog 4, gemiddeld 3, waarschuwing 2), ID `cf-…` en Opgelost als
  het uit Zabbix verdwijnt. Problemen die al open stonden toen de plugin aan
  ging, worden stil bijgehouden.
- De pagina toont de Zabbix-acties die zelf berichten sturen: zet die uit,
  behalve de actie voor de template ClusterForge.
