package upkeep

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// part draait header + één onderdeel + footer met vervangen paden.
func part(t *testing.T, body, mode string, env []string, repl ...string) (Result, string) {
	t.Helper()
	s := strings.NewReplacer("@MODE@", mode, "@DEGRADED@", "0", "@GALERA@", "0").Replace(header) + body + footer
	s = strings.NewReplacer(repl...).Replace(s)
	cmd := exec.Command("sh", "-c", s)
	cmd.Env = append(os.Environ(), env...)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
	return Parse(strings.Split(string(out), "\n"), mode == ModePreview), string(out)
}

func writeExe(t *testing.T, dir, name, body string) {
	t.Helper()
	if err := os.WriteFile(filepath.Join(dir, name), []byte("#!/bin/sh\n"+body), 0o755); err != nil {
		t.Fatal(err)
	}
}

// TestContainerCores: de libretranslate-situatie. Core dumps in de
// schrijflaag van een container gaan weg, een gewoon bestand dat core.5
// heet blijft staan.
func TestContainerCores(t *testing.T) {
	root := t.TempDir()
	app := filepath.Join(root, "overlay2", "abc", "diff", "app")
	if err := os.MkdirAll(app, 0o755); err != nil {
		t.Fatal(err)
	}
	core := make([]byte, 200<<10)
	copy(core, []byte{0x7f, 'E', 'L', 'F', 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0})
	for _, n := range []string{"core.101", "core.102"} {
		if err := os.WriteFile(filepath.Join(app, n), core, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	text := make([]byte, 200<<10)
	if err := os.WriteFile(filepath.Join(app, "core.5"), text, 0o600); err != nil {
		t.Fatal(err)
	}
	base := "/var/lib/docker/overlay2/*/diff /opt /srv /app /home /root"
	r, out := part(t, containerCoresPart, ModePreview, nil, base, root+"/overlay2/*/diff")
	if len(r.Items) != 1 || r.Items[0].Bytes != 2*200<<10 {
		t.Fatalf("voorbeeld: %+v\n%s", r, out)
	}
	if _, err := os.Stat(filepath.Join(app, "core.101")); err != nil {
		t.Fatal("een voorbeeld wist niets")
	}
	r, out = part(t, containerCoresPart, ModeRun, nil, base, root+"/overlay2/*/diff")
	if r.Items[0].Status != "ok" || !strings.Contains(r.Items[0].Note, "2 core dumps") {
		t.Fatalf("beurt: %+v\n%s", r, out)
	}
	for n, want := range map[string]bool{"core.101": false, "core.102": false, "core.5": true} {
		if _, err := os.Stat(filepath.Join(app, n)); (err == nil) != want {
			t.Fatalf("%s: bestaat=%v, wil %v", n, err == nil, want)
		}
	}
}

// TestDockerDefaults: daemon.json wordt aangevuld; wat er al staat blijft.
func TestDockerDefaults(t *testing.T) {
	if _, err := exec.LookPath("python3"); err != nil {
		t.Skip("geen python3")
	}
	dir := t.TempDir()
	bin := filepath.Join(dir, "bin")
	_ = os.MkdirAll(bin, 0o755)
	writeExe(t, bin, "docker", `exit 0`)
	writeExe(t, bin, "dockerd", `[ "$1" = --help ] && echo "--config-file"; exit 0`)
	dj := filepath.Join(dir, "daemon.json")
	if err := os.WriteFile(dj, []byte(`{"log-opts": {"max-size": "10m"}, "dns": ["1.1.1.1"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	p := strings.NewReplacer("@DLOGMB@", "50", "@DLOGFILES@", "3").Replace(dockerHead + dockerDefaultsPart)
	env := []string{"PATH=" + bin + ":" + os.Getenv("PATH")}
	r, out := part(t, p, ModePreview, env, "/etc/docker/daemon.json", dj)
	if r.Items[0].Status != "plan" || !strings.Contains(r.Items[0].Note, "max-file 3") || strings.Contains(r.Items[0].Note, "max-size") {
		t.Fatalf("voorbeeld: %+v\n%s", r, out)
	}
	r, out = part(t, p, ModeRun, env, "/etc/docker/daemon.json", dj)
	if r.Items[0].Status != "ok" {
		t.Fatalf("beurt: %+v\n%s", r, out)
	}
	var d map[string]any
	b, _ := os.ReadFile(dj)
	if err := json.Unmarshal(b, &d); err != nil {
		t.Fatalf("%v: %s", err, b)
	}
	opts := d["log-opts"].(map[string]any)
	core := d["default-ulimits"].(map[string]any)["core"].(map[string]any)
	if opts["max-size"] != "10m" || opts["max-file"] != "3" || core["Hard"] != float64(0) || d["dns"] == nil {
		t.Fatalf("daemon.json: %s", b)
	}
	// Een tweede keer verandert niets meer.
	r, _ = part(t, p, ModeRun, env, "/etc/docker/daemon.json", dj)
	if !strings.Contains(r.Items[0].Note, "al een grens") {
		t.Fatalf("tweede keer: %+v", r)
	}
	// Kapotte JSON: niets gewijzigd.
	_ = os.WriteFile(dj, []byte(`{kapot`), 0o644)
	r, _ = part(t, p, ModeRun, env, "/etc/docker/daemon.json", dj)
	if b, _ := os.ReadFile(dj); r.Items[0].Status != "fail" || string(b) != "{kapot" {
		t.Fatalf("kapot: %+v %s", r, b)
	}
}

// TestAppLogs: een dienst met een open logbestand zonder logrotate-regel
// krijgt er een; een te groot bestand wordt eerst ingekort.
func TestAppLogs(t *testing.T) {
	dir := t.TempDir()
	bin := filepath.Join(dir, "bin")
	lr := filepath.Join(dir, "logrotate.d")
	app := filepath.Join(dir, "app", "logs")
	for _, d := range []string{bin, lr, app} {
		_ = os.MkdirAll(d, 0o755)
	}
	writeExe(t, bin, "logrotate", `exit 0`)
	log := filepath.Join(app, "api.log")
	if err := os.WriteFile(log, make([]byte, 50<<20), 0o644); err != nil {
		t.Fatal(err)
	}
	svc := exec.Command("sh", "-c", "exec 3>>"+log+"; sleep 30")
	if err := svc.Start(); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = svc.Process.Kill(); _ = svc.Wait() }()
	p := strings.NewReplacer("@APPMB@", "10", "@APPDAYS@", "14").Replace(appLogsPart)
	env := []string{"PATH=" + bin + ":" + os.Getenv("PATH")}
	// De testmap staat in /tmp, dat het script anders overslaat.
	repl := []string{"/etc/logrotate.d", lr, "/etc/logrotate.conf", filepath.Join(dir, "none.conf"), "|/tmp/*|/var/tmp/*", ""}
	var r Result
	var out string
	for range 50 { // het proces moet zijn bestand eerst open hebben
		r, out = part(t, p, ModePreview, env, repl...)
		if strings.Contains(r.Items[0].Note, app) {
			break
		}
	}
	if r.Items[0].Status != "plan" || !strings.Contains(r.Items[0].Note, app+"/*.log") || r.Items[0].Bytes != 40<<20 {
		t.Fatalf("voorbeeld: %+v\n%s", r, out)
	}
	r, out = part(t, p, ModeRun, env, repl...)
	conf, _ := os.ReadFile(filepath.Join(lr, "clusterforge-apps"))
	if r.Items[0].Status != "ok" || !strings.Contains(string(conf), app+"/*.log\n") || !strings.Contains(string(conf), "\n{\n") || !strings.Contains(string(conf), "maxsize 10M") {
		t.Fatalf("beurt: %+v\n%s\n%s", r, out, conf)
	}
	if st, _ := os.Stat(log); st.Size() != 10<<20 {
		t.Fatalf("ingekort tot %d", st.Size())
	}
	// Staat het pad al in een andere regel, dan geen eigen regel.
	_ = os.Remove(filepath.Join(lr, "clusterforge-apps"))
	_ = os.WriteFile(filepath.Join(lr, "myapp"), []byte(app+"/*.log {\n daily\n}\n"), 0o644)
	r, _ = part(t, p, ModePreview, env, repl...)
	if strings.Contains(r.Items[0].Note, app) {
		t.Fatalf("dubbele regel: %+v", r)
	}
}

// TestBinlog: bewaartijd zetten, ook in een .cnf, en oude binlogs wissen.
func TestBinlog(t *testing.T) {
	dir := t.TempDir()
	cnf := filepath.Join(dir, "conf.d")
	_ = os.MkdirAll(cnf, 0o755)
	calls := filepath.Join(dir, "calls")
	writeExe(t, dir, "pgrep", `[ "$2" = mariadbd ] && exit 0; exit 1`)
	writeExe(t, dir, "mariadb", `q="$4"
case "$q" in
  "SELECT 1") echo 1 ;;
  *wsrep_cluster_size*) ;;
  "SELECT @@GLOBAL.log_bin") echo 1 ;;
  "SHOW BINARY LOGS") if [ -f "`+calls+`" ]; then printf 'b.3\t100\n'; else printf 'b.1\t1000\nb.2\t500\nb.3\t100\n'; fi ;;
  "SELECT @@GLOBAL.binlog_expire_logs_seconds") echo 2592000 ;;
  *) echo "$q" >> "`+calls+`" ;;
esac
`)
	p := Policy{BinlogDays: 7}
	s := strings.Replace(Script(p, ModeUrgent, NodeEnv{}), "/etc/mysql/mariadb.conf.d /etc/mysql/conf.d /etc/my.cnf.d", cnf, 1)
	s = s[:strings.Index(s, "step \"meten wat er groeit\"")] + footer
	cmd := exec.Command("sh", "-c", s)
	cmd.Env = append(os.Environ(), "PATH="+dir+":"+os.Getenv("PATH"))
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
	r := Parse(strings.Split(string(out), "\n"), false)
	got, _ := os.ReadFile(calls)
	if string(got) != "SET GLOBAL binlog_expire_logs_seconds = 604800\nPURGE BINARY LOGS BEFORE NOW() - INTERVAL 7 DAY\n" {
		t.Fatalf("aanroepen: %q\n%s", got, out)
	}
	c, _ := os.ReadFile(filepath.Join(cnf, "90-clusterforge-binlog.cnf"))
	if !strings.Contains(string(c), "[mysqld]\nbinlog_expire_logs_seconds = 604800") {
		t.Fatalf("cnf: %s", c)
	}
	if len(r.DB) != 1 || r.DB[0].Action != "binlog" || !strings.Contains(r.DB[0].Note, "1500 bytes gewist") {
		t.Fatalf("%+v", r.DB)
	}
}

// TestGrowthPart meet echt in de testcontainer: de volste schijf en mappen.
func TestGrowthPart(t *testing.T) {
	if _, err := exec.LookPath("du"); err != nil {
		t.Skip("geen du")
	}
	r, out := part(t, growthPart, ModeRun, nil)
	found := false
	for _, d := range r.Dirs {
		found = found || d.Name == r.FullMount
	}
	if r.FullMount == "" || r.FullPct <= 0 || !found {
		t.Fatalf("%+v\n%s", r, out)
	}
}
