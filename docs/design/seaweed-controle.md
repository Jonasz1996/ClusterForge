# SeaweedFS-controle (plugin seaweed-controle, 8/12)

Aanleiding: `volume.fsck -findMissingChunksInFiler` (read-only) vond in het
media-SeaweedFS 32 van 104.837 bestanden met chunks die op alle drie de
kopieën ontbreken: 30 afleveringen die op 3/12 tussen 08:57 en 09:21
geïmporteerd werden, en 2 logbestanden van Prowlarr. Lezen gaf EIO, en zo'n
700 analysetaken van het platform faalden.

## Wat de plugin doet

- **Elke zondag 10:00** (overdag, zodat prio 5 niemand wekt) per
  SeaweedFS-cluster `lock; volume.fsck -v -findMissingChunksInFiler; unlock`
  op één node met een master (de leider als het kan), met `nice`/`ionice`,
  hoogstens 4 uur. De uitvoer wordt per (volume server, volume) gelezen: een
  bestand dat op elke kopie van zijn volume mist, is **kapot** (prio 5); mist
  het maar op een deel, dan is het **onvolledig** (prio 3). De lijst staat
  per run in `seaweed_fsck_runs` (migratie 00243) en op Back-ups → SeaweedFS.
- **Meldingen** via de centrale meldingen: probleem-ID per cluster
  (`seaweedlost:`, `seaweedpartial:`), en Opgelost zodra een run niets meer
  vindt.
- **Elke 5 min** het journal van elke `weed mount`-unit (uit de facts):
  100 of meer regels met een niet gevonden chunk (404) in 15 min is een
  storm (prio 4, Opgelost onder 10). Stijgt `NRestarts` van de unit (crash,
  OOM, kill), dan een melding (prio 3) en een uur later een extra controle
  (hoogstens één per dag).
- **Nooit wissen.** Geen `-reallyDeleteFromVolume`, `-reallyDeleteFilerEntries`,
  `-forcePurging`, `fs.rm` of `volume.fix.replication`: `FsckScript` weigert
  ze en een test bewaakt het. Een kapot bestand opnieuw maken is aan de app
  (media: hash-controle na import, "beschadigd" en opnieuw downloaden).

## Onderzoek: waarom verdwijnen chunks terwijl de filer-entry blijft?

Correctie 8/12: het mediacluster draait overal **3.97** (master, filer,
volume én `weed mount` "30GB 3.97 76452ab59"), `latest` is nooit gebruikt.
De eerste analyse (ongepinde versies, fixes van nov-dec in 4.5x) klopt dus
niet en is weggehaald.

Gegevens: 30 mkv's van 1,2-1,9 GB, op 3/12 tussen 08:57 en 09:21 via de
mount geschreven (import door arr), mount met `-concurrentWriters 8`,
`-cacheDirWrite /var/cache/weed-mount/write`, MemoryMax 2G. Rond dat
tijdstip is `platform.env` aangepast (back-up `voor-qbit46-20261203`).
Toepassen herstart dan `cf-platform-mount` en, door `Requires=`, ook het
platform.

Wat fsck zegt: de entry verwijst naar needles die **geen enkele** volume
server heeft. Een kapotte schijf laat minstens één kopie over, dus zijn de
chunks gewist (de filer wist bij elke update van een entry de chunks die de
nieuwe lijst niet meer noemt) of nooit geschreven.

Wat de bron van 3.97 zegt (`weed/mount/weedfs_file_sync.go`, `doFlush`):
de mount wacht tot alle uploads klaar zijn (`FlushData`) en zet pas daarna
de chunks in de entry (`CreateEntry`). Een chunk komt alleen in de lijst na
een geslaagde upload. Een herstart **tijdens** het uploaden geeft dus een
leeg of afgekapt bestand (de oude entry blijft), niet een entry met
ontbrekende chunks. Een mount die bij SIGTERM stopt, schrijft in 3.97 niet
weg wat open staat (pas gerepareerd in #13373, versie 4.57).

Het waarschijnlijkste verloop is daarom twee stappen:

1. Toepassen herstart de mount tijdens de import: wat in de schrijfcache
   stond is weg, arr ziet een fout en schrijft het bestand opnieuw.
2. Een tweede schrijver met een **verouderde entry** (een handle of de
   metaCache van vóór de herstart, of een andere node) doet `UpdateEntry`
   of `CreateEntry` met zijn oude chunklijst. De filer ziet de nieuwe chunks
   dan als garbage en wist ze, terwijl de entry naar de oude chunks wijst die
   bij het overschrijven al gewist waren. Resultaat: entry blijft, chunks
   op alle kopieën weg.

Niet bewezen zonder logs. Wat het beslist, per kapot bestand:

```
printf 'fs.meta.cat /pad/naar/bestand.mkv\n' | weed shell -master=127.0.0.1:9333
```

Liggen de `modified_ts_ns` van de chunks vóór 08:57, dan is een oude lijst
teruggeschreven (stap 2). Liggen ze binnen 08:57-09:21, dan zijn de nieuwe
chunks achteraf gewist. Verder: het journal van `cf-platform-mount` en van
de filer op 3/12 08:50-09:40, en het tijdstip van de Toepassen-job.

**Is 4.57 nodig?** Niet als oplossing. #13373 zou de herstart zachter maken,
maar de zachte stop hieronder doet dat in 3.97 al. Aanbeveling: op 3.97
blijven; een nieuwe versie alleen na een test op een testcluster. Jonas
beslist.

**Bijvondst:** de replicatiejob stuurde `volume.fix.replication` zonder
`-force`; in 3.97 is dat alleen een simulatie, zodat een ontbrekende kopie
nooit opnieuw gemaakt werd. Nu `-force -doDelete=false` (maakt kopieën, wist
nooit iets).

## Preventief in het template media-platform

- Standaard image `chrislusf/seaweedfs:3.97` (vast, nooit `latest`). De
  plugin meldt verschillende versies over de nodes.
- **Zachte stop**: `cf-platform-mount` heeft `ExecStop=platform-ctl.sh
  mount-stop` (`TimeoutStopSec=720`). Elke stop of herstart, ook door
  Toepassen of een gewijzigde `platform.env`, wacht tot geen enkel proces
  nog een bestand op de mount open heeft om te schrijven én het
  wisselbestand (`/var/cache/weed-mount/write`) leeg is, hoogstens 600 s
  (`MOUNT_STOP_WACHT`), en zegt het in het journal als hij toch moet stoppen.
- De waakhond van een hangende mount stuurt eerst SIGTERM en pas 35 s later
  SIGKILL.
- `verfris` wacht zolang er nog data in het wisselbestand staat (hoogstens
  30 min), behalve boven 1843 MB, dicht bij MemoryMax.
