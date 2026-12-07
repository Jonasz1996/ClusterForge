package agent

import (
	"os"
	"path/filepath"
	"testing"
)

// TestAptLockBusy: bugs 7/12 punt 4 (relay-03 op een verse CT).
func TestAptLockBusy(t *testing.T) {
	for out, want := range map[string]bool{
		"E: Could not get lock /var/lib/dpkg/lock-frontend. It is held by process 812 (apt-get)\n":                  true,
		"E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), is another process using it?\n": true,
		"E: Unable to lock directory /var/lib/apt/lists/\n":                                                         true,
		"E: Unable to locate package foo\n":                                                                         false,
	} {
		if got := aptLockBusy([]byte(out)); got != want {
			t.Errorf("aptLockBusy(%q) = %v", out, got)
		}
	}
}

func TestEnsureAptLockWait(t *testing.T) {
	root := t.TempDir()
	a := &Agent{Root: root}
	a.ensureAptLockWait() // zonder apt: niets
	if _, err := os.Stat(filepath.Join(root, aptLockConfPath)); err == nil {
		t.Fatal("zonder /etc/apt hoort er niets te komen")
	}
	if err := os.MkdirAll(filepath.Join(root, "/etc/apt/apt.conf.d"), 0o755); err != nil {
		t.Fatal(err)
	}
	a.ensureAptLockWait()
	b, err := os.ReadFile(filepath.Join(root, aptLockConfPath))
	if err != nil || string(b) != aptLockConf {
		t.Fatalf("%q %v", b, err)
	}
}

// TestOPNOptionalServices: bugs 7/12 scan punt 5. eastpect (Zenarmor) die
// stilstaat, of een dienst met nocheck, is geen dienst die draait hoort.
func TestOPNOptionalServices(t *testing.T) {
	got := parseOPNServices([]byte(`[{"name":"eastpect","status":"eastpect is not running."},{"name":"unbound","status":"unbound is not running."},
{"name":"x","nocheck":1,"status":"x is not running."},{"name":"eastpect2","status":"eastpect2 is running as pid 3."}]`))
	want := map[string]string{"eastpect": "disabled", "unbound": "enabled", "x": "disabled", "eastpect2": "enabled"}
	for _, s := range got {
		if want[s.Name] != s.Enabled {
			t.Errorf("%s: %s", s.Name, s.Enabled)
		}
	}
}
