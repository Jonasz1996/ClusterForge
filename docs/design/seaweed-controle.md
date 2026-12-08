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

Wat fsck zegt: de entry in de filer verwijst naar needles die **geen enkele**
volume server heeft. Een kapotte schijf of een verloren replica laat er
minstens één kopie over. Dus is de chunk ofwel door de filer als "garbage"
gewist (de filer wist bij elke update de chunks die de nieuwe lijst niet meer
noemt), ofwel stond hij nooit in een volume terwijl de entry er toch naar
verwijst.

Wat in onze opzet meespeelt:

1. **Image `chrislusf/seaweedfs:latest`, niet vastgezet.** `platform-weed.sh`
   haalt het image alleen als het ontbreekt: elke node houdt de versie van
   het moment waarop hij het haalde, en de mount (weed uit hetzelfde image)
   kan een andere versie zijn dan de filer op een andere node. Op 3/12 was
   `latest` hoogstens 4.56 (30/11). SeaweedFS repareerde net in die weken
   fouten in precies deze hoek (filer/mount wist levende chunks):
   - #12940 (24/11): bij gelijke tijdstempels zag de filer een levende chunk
     als garbage;
   - #12992 (27/11): garbage vergelijken op needle in plaats van op de
     schrijfwijze van de file id;
   - #13224 (2/12): manifesten bij een update;
   - #13373 (4/12, in 4.57): weed mount liet bij SIGTERM gebufferde
     schrijfacties vallen die de kernel al bevestigd had;
   - #13528 (8/12, na 4.57): een mount vouwt sinds 6/11 (#12462) elke 256
     kleine chunks samen in een manifest; dat vouwen veranderde de chunks
     terwijl uploads ze lazen, waarna de garbage-controle chunks zonder id
     zag.
   De twee Prowlarr-logs (bestanden die met kleine stukjes groeien, dus veel
   kleine chunks) passen bij dat vouwen; grote afleveringen van 1-2 GB zijn
   500-1000 chunks van 2 MB.
2. **Herstarts van de mount tijdens een grote import.** De mount buffert tot
   1 GB (`-writeBufferSizeMB`); `verfris` herstart hem boven 1536 MB, de
   waakhond doodde hem meteen met SIGKILL, en MemoryMax 2G doodt hem hard.
   Zo'n stop verliest wat nog niet weggeschreven was (gaten of afgekapte
   bestanden), en vóór 4.57 ook bij een gewone SIGTERM. Op zich geeft dat
   geen ontbrekende chunks in fsck, maar het vergroot de kans op de races
   hierboven.

Zonder de logs van 3/12 is de precieze oorzaak niet te bewijzen. Wat het
beslist: de versie per node (`weed version`, ook op de pagina), het journal
van `cf-platform-mount` rond 3/12 08:50-09:40 (OOM, kill, uploadfouten) en
de volumes van de kapotte bestanden (een volume dat niet meer bestaat staat
apart in de lijst).

## Preventief in het template media-platform

- Standaard image `chrislusf/seaweedfs:4.57` (vast). De plugin meldt
  verschillende versies over de nodes en versies onder 4.57.
- De waakhond van de mount stuurt eerst SIGTERM (weed 4.57+ schrijft dan nog
  weg wat open staat, hoogstens 30 s) en pas 35 s later SIGKILL.
- `verfris` wacht zolang er nog data in het wisselbestand van de mount staat
  (hoogstens 30 min), behalve boven 1843 MB, dicht bij MemoryMax.
