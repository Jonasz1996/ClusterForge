package agent

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/nats-io/nats.go"

	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// Config-back-up (plugin configbackup, 8/12): bestanden onder /etc en zo
// verder lezen als tar.gz en gekozen bestanden terugzetten. De inhoud komt
// nooit in een log.

func (a *Agent) onConfigBackup(m *nats.Msg) {
	go func() {
		res := a.handleConfigBackup(m.Data)
		data, err := envelope(protocol.TypeConfigBackupResult, res)
		if err != nil {
			return
		}
		if err := m.Respond(data); err != nil {
			a.Log.Warn("antwoord op config-back-up sturen mislukt", "err", err)
		}
	}()
}

func (a *Agent) handleConfigBackup(data []byte) protocol.ConfigBackupResponse {
	var env protocol.Envelope
	var req protocol.ConfigBackupRequest
	if err := json.Unmarshal(data, &env); err != nil || env.Type != protocol.TypeConfigBackupRequest {
		return protocol.ConfigBackupResponse{Error: "ongeldig verzoek"}
	}
	if err := json.Unmarshal(env.Body, &req); err != nil {
		return protocol.ConfigBackupResponse{Error: "ongeldig verzoek"}
	}
	if !req.Deadline.IsZero() && time.Now().After(req.Deadline) {
		return protocol.ConfigBackupResponse{Error: "verzoek verlopen; klopt de klok van deze node?"}
	}
	switch req.Op {
	case protocol.ConfigBackupOpCollect:
		return a.collectConfig(req.Paths)
	case protocol.ConfigBackupOpRestore:
		return a.restoreConfig(req.Files)
	}
	return protocol.ConfigBackupResponse{Error: "onbekend verzoek " + req.Op}
}

// countWriter telt wat er geschreven is.
type countWriter struct {
	w io.Writer
	n int
}

func (c *countWriter) Write(p []byte) (int, error) {
	n, err := c.w.Write(p)
	c.n += n
	return n, err
}

var errConfigTooBig = errors.New("te groot")

// collectConfig leest paths in een tar.gz.
func (a *Agent) collectConfig(paths []string) protocol.ConfigBackupResponse {
	var res protocol.ConfigBackupResponse
	if len(paths) == 0 || len(paths) > protocol.MaxConfigPaths {
		return protocol.ConfigBackupResponse{Error: fmt.Sprintf("1 tot %d paden", protocol.MaxConfigPaths)}
	}
	for _, p := range paths {
		if msg := protocol.ValidConfigPath(p); msg != "" {
			return protocol.ConfigBackupResponse{Error: msg}
		}
	}
	var buf bytes.Buffer
	cw := &countWriter{w: &buf}
	gz, _ := gzip.NewWriterLevel(cw, gzip.BestCompression)
	tw := tar.NewWriter(gz)
	seen := map[string]bool{}
	add := func(logical, real string, fi fs.FileInfo) error {
		if seen[logical] {
			return nil
		}
		seen[logical] = true
		if protocol.ValidConfigPath(logical) != "" || protocol.ConfigBackupVolatileName(logical) {
			return nil
		}
		link := ""
		switch {
		case fi.Mode().IsRegular():
			if fi.Size() > protocol.MaxConfigFile {
				res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: logical, Why: fmt.Sprintf("groter dan %d KiB", protocol.MaxConfigFile>>10)})
				return nil
			}
		case fi.Mode()&fs.ModeSymlink != 0:
			l, err := os.Readlink(real)
			if err != nil {
				res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: logical, Why: "koppeling onleesbaar"})
				return nil
			}
			link = l
		default:
			// Mappen komen er bij het terugzetten vanzelf; sockets,
			// apparaten en pijpen gaan niet mee.
			return nil
		}
		if res.Files >= protocol.MaxConfigFiles {
			return fmt.Errorf("meer dan %d bestanden; kies kleinere mappen", protocol.MaxConfigFiles)
		}
		hdr, err := tar.FileInfoHeader(fi, link)
		if err != nil {
			res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: logical, Why: "onleesbaar"})
			return nil
		}
		hdr.Name = strings.TrimPrefix(logical, "/")
		hdr.Format = tar.FormatPAX
		var data []byte
		if link == "" {
			data, err = os.ReadFile(real)
			if err != nil {
				res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: logical, Why: "onleesbaar"})
				return nil
			}
			hdr.Size = int64(len(data))
		}
		if err := tw.WriteHeader(hdr); err != nil {
			return err
		}
		if _, err := tw.Write(data); err != nil {
			return err
		}
		res.Files++
		if cw.n > protocol.MaxConfigArchive {
			return errConfigTooBig
		}
		return nil
	}
	for _, p := range paths {
		real, err := a.path(p)
		if err != nil {
			return protocol.ConfigBackupResponse{Error: err.Error()}
		}
		fi, err := os.Lstat(real)
		if errors.Is(err, fs.ErrNotExist) {
			res.Missing = append(res.Missing, p)
			continue
		}
		if err != nil {
			res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: p, Why: "onleesbaar"})
			continue
		}
		if !fi.IsDir() {
			if err := add(p, real, fi); err != nil {
				return tooBig(err, p)
			}
			continue
		}
		err = filepath.WalkDir(real, func(r string, d fs.DirEntry, err error) error {
			rel, _ := filepath.Rel(real, r)
			logical := path.Join(p, filepath.ToSlash(rel))
			if err != nil {
				res.Skipped = append(res.Skipped, protocol.ConfigSkipped{Path: logical, Why: "onleesbaar"})
				if d != nil && d.IsDir() {
					return fs.SkipDir
				}
				return nil
			}
			if d.IsDir() {
				if r != real && (protocol.ConfigBackupVolatileName(logical) || protocol.ValidConfigPath(logical) != "") {
					return fs.SkipDir
				}
				return nil
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			return add(logical, r, info)
		})
		if err != nil {
			return tooBig(err, p)
		}
	}
	if err := tw.Close(); err != nil {
		return protocol.ConfigBackupResponse{Error: err.Error()}
	}
	if err := gz.Close(); err != nil {
		return protocol.ConfigBackupResponse{Error: err.Error()}
	}
	if cw.n > protocol.MaxConfigArchive {
		return tooBig(errConfigTooBig, "")
	}
	res.Archive = buf.Bytes()
	return res
}

func tooBig(err error, p string) protocol.ConfigBackupResponse {
	if errors.Is(err, errConfigTooBig) {
		msg := fmt.Sprintf("de back-up is groter dan %d KiB (gecomprimeerd)", protocol.MaxConfigArchive>>10)
		if p != "" {
			msg += " bij " + p + "; zet grote mappen bij Overslaan of kies een kleiner pad"
		}
		return protocol.ConfigBackupResponse{Error: msg}
	}
	return protocol.ConfigBackupResponse{Error: err.Error()}
}

// restoreConfig zet files terug. Wat er stond, gaat eerst naar
// ConfigBackupRestoreDir/<tijd>/.
func (a *Agent) restoreConfig(files []protocol.ConfigFile) protocol.ConfigBackupResponse {
	if len(files) == 0 || len(files) > protocol.MaxConfigFiles {
		return protocol.ConfigBackupResponse{Error: "geen of te veel bestanden"}
	}
	total := 0
	for _, f := range files {
		if msg := protocol.ValidConfigPath(f.Path); msg != "" {
			return protocol.ConfigBackupResponse{Error: msg}
		}
		if f.Path == "/etc" || f.Path == "/etc/pve" {
			return protocol.ConfigBackupResponse{Error: "een map zet je niet terug, alleen bestanden"}
		}
		total += len(f.Data)
	}
	if total > protocol.MaxConfigArchive {
		return protocol.ConfigBackupResponse{Error: "te veel gegevens in één keer; zet minder bestanden tegelijk terug"}
	}
	stamp := time.Now().UTC().Format("20060102-150405")
	saveRoot, err := a.path(path.Join(protocol.ConfigBackupRestoreDir, stamp))
	if err != nil {
		return protocol.ConfigBackupResponse{Error: err.Error()}
	}
	var res protocol.ConfigBackupResponse
	for _, f := range files {
		r := protocol.ConfigRestored{Path: f.Path}
		saved, err := a.restoreOne(f, saveRoot)
		if saved {
			r.Saved = path.Join(protocol.ConfigBackupRestoreDir, stamp, f.Path)
		}
		if err != nil {
			r.Error = err.Error()
		}
		res.Restored = append(res.Restored, r)
	}
	return res
}

func (a *Agent) restoreOne(f protocol.ConfigFile, saveRoot string) (bool, error) {
	target, err := a.path(f.Path)
	if err != nil {
		return false, err
	}
	saved := false
	if fi, err := os.Lstat(target); err == nil {
		if fi.IsDir() {
			return false, errors.New("daar staat nu een map")
		}
		dst := filepath.Join(saveRoot, f.Path)
		if err := os.MkdirAll(filepath.Dir(dst), 0o700); err != nil {
			return false, fmt.Errorf("kopie van wat er stond: %w", err)
		}
		if fi.Mode()&fs.ModeSymlink != 0 {
			l, err := os.Readlink(target)
			if err == nil {
				err = os.Symlink(l, dst)
			}
			if err != nil {
				return false, fmt.Errorf("kopie van wat er stond: %w", err)
			}
		} else {
			old, err := os.ReadFile(target)
			if err == nil {
				err = os.WriteFile(dst, old, 0o600)
			}
			if err != nil {
				return false, fmt.Errorf("kopie van wat er stond: %w", err)
			}
		}
		saved = true
	}
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return saved, err
	}
	if f.Link != "" {
		_ = os.Remove(target)
		return saved, os.Symlink(f.Link, target)
	}
	// /etc/pve is pmxcfs: geen rechten of eigenaar, en schrijven in plaats
	// van een tijdelijk bestand hernoemen.
	if f.Path == "/etc/pve" || strings.HasPrefix(f.Path, "/etc/pve/") {
		return saved, os.WriteFile(target, f.Data, 0o640)
	}
	mode := fs.FileMode(f.Mode) & fs.ModePerm
	if mode == 0 {
		mode = 0o644
		if fi, err := os.Stat(target); err == nil {
			mode = fi.Mode().Perm()
		}
	}
	tmp, err := os.CreateTemp(filepath.Dir(target), ".cf-terugzetten-*")
	if err != nil {
		return saved, err
	}
	defer func() { _ = os.Remove(tmp.Name()) }()
	if _, err := tmp.Write(f.Data); err != nil {
		_ = tmp.Close()
		return saved, err
	}
	if err := tmp.Close(); err != nil {
		return saved, err
	}
	if err := os.Chmod(tmp.Name(), mode); err != nil {
		return saved, err
	}
	// Eigenaar lukt alleen als root; de agent draait als root.
	_ = os.Lchown(tmp.Name(), f.UID, f.GID)
	if fi, err := os.Lstat(target); err == nil && fi.Mode()&fs.ModeSymlink != 0 {
		_ = os.Remove(target) // rename zou de koppeling volgen noch vervangen
	}
	return saved, os.Rename(tmp.Name(), target)
}
