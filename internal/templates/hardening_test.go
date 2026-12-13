package templates

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestHardeningScript(t *testing.T) {
	o := HardeningOptions{Template: "authentik", Keepalived: true, PostgreSQL: true, Docker: true}
	s := HardeningScript(o)
	for _, want := range []string{"ALLOWDEVFILE=/dev/shm/PostgreSQL.*", "ALLOWIPCPROC=/usr/bin/dockerd", "ALLOW_SSH_ROOT_USER=prohibit-password",
		"disable --now unattended-upgrades", "smtpd_banner = $myhostname ESMTP", "chmod 640"} {
		if !strings.Contains(s, want) {
			t.Errorf("script mist %q", want)
		}
	}
	if strings.Contains(HardeningScript(HardeningOptions{Template: "docker"}), "unattended-upgrades") {
		t.Error("unattended-upgrades uit op een node zonder keepalived")
	}
	for _, sc := range []string{s, HardeningCheck(o)} {
		if out, err := exec.Command("sh", "-n", "-c", sc).CombinedOutput(); err != nil {
			t.Fatalf("sh -n: %v %s", err, out)
		}
	}

	// resolv.conf-deel echt draaien op een kopie.
	dir := t.TempDir()
	f := filepath.Join(dir, "resolv.conf")
	if err := os.WriteFile(f, []byte("search a.lan\nnameserver 192.168.10.1\nsearch b.lan a.lan\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	part := s[:strings.Index(s, "# 2.")]
	part = strings.Replace(part, "f=/etc/resolv.conf", "f="+f, 1)
	if out, err := exec.Command("sh", "-c", part).CombinedOutput(); err != nil {
		t.Fatalf("%v %s", err, out)
	}
	b, _ := os.ReadFile(f)
	if string(b) != "search a.lan b.lan\nnameserver 192.168.10.1\n" {
		t.Fatalf("resolv.conf = %q", b)
	}
}
