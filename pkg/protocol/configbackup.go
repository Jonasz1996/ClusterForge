package protocol

import (
	"fmt"
	"path"
	"slices"
	"strings"
	"time"
)

// Config-back-up (plugin configbackup, 8/12): de agent leest
// configuratiebestanden van zijn node (op een Proxmox-host /etc/pve,
// /etc/network/interfaces en zo verder) en geeft ze als tar.gz terug; de
// server bewaart ze versleuteld met de masterkey, met versies, verschil en
// terugzetten. Terugzetten schrijft gekozen bestanden terug; de agent
// bewaart eerst een kopie van wat er stond onder ConfigBackupRestoreDir.
//
// De agent leest en schrijft alleen onder ConfigBackupRoots en nooit de
// wachtwoordbestanden in ConfigBackupDenied. De inhoud gaat nooit in een
// log of in de uitvoer van een taak.

// ConfigBackupSince is de eerste protocolversie met het subject cfgbackup.
const ConfigBackupSince = 64

// SubjectConfigBackup draagt de verzoeken: cf.node.<id>.cfgbackup.
const SubjectConfigBackup = "cfgbackup"

const (
	TypeConfigBackupRequest = "cfgbackup_request"
	TypeConfigBackupResult  = "cfgbackup_result"
)

// Soorten verzoek.
const (
	// ConfigBackupOpCollect leest Paths (bestanden of mappen) in een tar.gz.
	ConfigBackupOpCollect = "collect"
	// ConfigBackupOpRestore schrijft Files terug.
	ConfigBackupOpRestore = "restore"
)

const (
	// ConfigBackupTimeout is hoe lang een verzoek mag duren.
	ConfigBackupTimeout = 90 * time.Second
	// MaxConfigFile is het grootste bestand dat meegaat; een groter staat
	// bij Skipped.
	MaxConfigFile = 1 << 20
	// MaxConfigArchive is de grootste tar.gz (en de som van de bestanden bij
	// terugzetten); als base64 in JSON moet hij onder de grens van NATS
	// (1 MB) blijven.
	MaxConfigArchive = 680 << 10
	// MaxConfigFiles is het meeste aantal bestanden in één back-up.
	MaxConfigFiles = 4000
	// MaxConfigPaths is het meeste aantal paden in één verzoek.
	MaxConfigPaths = 200
	// ConfigBackupRestoreDir is waar de agent bewaart wat er stond voor hij
	// een bestand terugzette: <dir>/<tijd>/<pad>.
	ConfigBackupRestoreDir = "/var/lib/clusterforge/configbackup"
)

// ConfigBackupRoots zijn de mappen waaronder de agent leest en schrijft.
var ConfigBackupRoots = []string{"/etc", "/usr/local/etc", "/root/.ssh", "/var/spool/cron/crontabs"}

// ConfigBackupDenied zijn paden (bestand of map) die nooit meegaan:
// wachtwoordhashes en de sleutels van de agent zelf (terugzetten zou de
// agent van zijn server afsnijden).
var ConfigBackupDenied = []string{"/etc/shadow", "/etc/shadow-", "/etc/gshadow", "/etc/gshadow-", "/etc/security/opasswd", "/etc/clusterforge"}

// ConfigBackupVolatile zijn namen die de agent overslaat omdat ze om de
// paar seconden veranderen (de status van Proxmox HA) of virtueel zijn.
// Een naam die met een punt begint direct onder /etc/pve (.members,
// .vmlist, .rrd, ...) is ook virtueel.
var ConfigBackupVolatile = []string{"lrm_status", "lrm_status.tmp", "manager_status", "lock"}

// ConfigBackupVolatileName zegt of de agent p overslaat.
func ConfigBackupVolatileName(p string) bool {
	dir, base := path.Split(p)
	if dir == "/etc/pve/" && strings.HasPrefix(base, ".") {
		return true
	}
	if strings.HasPrefix(p, "/etc/pve/") {
		if slices.Contains(ConfigBackupVolatile, base) || strings.HasPrefix(base, "lrm_status.tmp.") {
			return true
		}
		// /etc/pve/priv/lock: de sloten van pmxcfs.
		if strings.HasPrefix(p, "/etc/pve/priv/lock/") || p == "/etc/pve/priv/lock" {
			return true
		}
	}
	return false
}

// ValidConfigPath zegt waarom p geen geldig pad is, of "".
func ValidConfigPath(p string) string {
	if p == "" || !strings.HasPrefix(p, "/") {
		return fmt.Sprintf("%q is geen absoluut pad", p)
	}
	if len(p) > 1024 || strings.ContainsAny(p, "\x00\n\r") {
		return fmt.Sprintf("ongeldig pad %q", p)
	}
	if path.Clean(p) != p {
		return fmt.Sprintf("%q is geen net pad (geen .., // of / op het einde)", p)
	}
	for _, d := range ConfigBackupDenied {
		if p == d || strings.HasPrefix(p, d+"/") {
			return fmt.Sprintf("%s gaat nooit mee (wachtwoordhashes of de sleutels van de agent)", p)
		}
	}
	for _, r := range ConfigBackupRoots {
		if p == r || strings.HasPrefix(p, r+"/") {
			return ""
		}
	}
	return fmt.Sprintf("%s ligt niet onder %s", p, strings.Join(ConfigBackupRoots, ", "))
}

// ConfigBackupRequest is een verzoek aan de agent.
type ConfigBackupRequest struct {
	ID       string    `json:"id"`
	Op       string    `json:"op"`
	Deadline time.Time `json:"deadline"`
	// Paths bij collect: bestanden of mappen (die gaan helemaal mee).
	Paths []string `json:"paths,omitempty"`
	// Files bij restore.
	Files []ConfigFile `json:"files,omitempty"`
}

// ConfigFile is één bestand om terug te zetten.
type ConfigFile struct {
	Path string `json:"path"`
	// Mode zijn de permissiebits (0644); 0 laat ze zoals ze staan.
	Mode uint32 `json:"mode,omitempty"`
	UID  int    `json:"uid"`
	GID  int    `json:"gid"`
	// Link is het doel van een symbolische koppeling; dan geen Data.
	Link string `json:"link,omitempty"`
	Data []byte `json:"data,omitempty"`
}

// ConfigSkipped is een bestand dat niet meeging.
type ConfigSkipped struct {
	Path string `json:"path"`
	Why  string `json:"why"`
}

// ConfigRestored is de uitkomst per teruggezet bestand.
type ConfigRestored struct {
	Path string `json:"path"`
	// Saved is waar de agent de vorige inhoud bewaarde; leeg als er niets
	// stond.
	Saved string `json:"saved,omitempty"`
	Error string `json:"error,omitempty"`
}

// ConfigBackupResponse is het antwoord.
type ConfigBackupResponse struct {
	Error string `json:"error,omitempty"`
	// Archive is de tar.gz (collect).
	Archive []byte          `json:"archive,omitempty"`
	Files   int             `json:"files,omitempty"`
	Missing []string        `json:"missing,omitempty"`
	Skipped []ConfigSkipped `json:"skipped,omitempty"`
	// Restored per bestand (restore).
	Restored []ConfigRestored `json:"restored,omitempty"`
}
