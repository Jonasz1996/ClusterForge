package templates

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestDraaitVersieNaHerstart (backlog 289): cssthema en VaultX wachten na
// een herstart tot ze gezond antwoorden; lukt dat niet, dan faalt
// restart-if-changed en stopt de rollende uitrol op deze node. Een gestopte
// dienst wordt niet gecontroleerd (try-restart start hem niet).
func TestDraaitVersieNaHerstart(t *testing.T) {
	tpl, c := ctContext(t, nil)
	files, _ := npmFiles(t, tpl, c)
	ct := newCTNode(t, files[ctCtl], files[ctBase], "SECRET_KEY="+ctSecret+"\n", "abc123", "cssthema", 5433)

	vtpl, vc := vxContext(t, nil)
	vfiles, _ := npmFiles(t, vtpl, vc)
	vx := newVXNode(t, vfiles[vxCtl], "", vfiles[vxBase], "SECRET_KEY="+vxSecret+"\n", "abc123", "", "vaultx")

	type node struct {
		naam string
		dir  string
		run  func(...string) (string, error)
		unit string
	}
	for _, n := range []node{
		{"cssthema", ct.dir, ct.run, "cf-cssthema-api"},
		{"vaultx", vx.dir, vx.run, "cf-vaultx"},
	} {
		t.Run(n.naam, func(t *testing.T) {
			_ = os.Remove(filepath.Join(n.dir, "gezond"))
			out, err := n.run("restart-if-changed")
			if err == nil || !strings.Contains(out, "antwoordt niet gezond") || !strings.Contains(out, "abc123") {
				t.Fatalf("ongezond na herstart moet falen: %v\n%s", err, out)
			}
			write(t, map[string]string{filepath.Join(n.dir, "gezond"): ""})
			out, err = n.run("restart-if-changed")
			if err != nil || !strings.Contains(out, "draait commit abc123 en is gezond") {
				t.Fatalf("gezond na herstart: %v\n%s", err, out)
			}
			b, _ := os.ReadFile(filepath.Join(n.dir, "log"))
			if !strings.Contains(string(b), "try-restart "+n.unit) {
				t.Errorf("geen herstart van %s:\n%s", n.unit, b)
			}
			// Een gestopte dienst: geen herstart-controle.
			stub := filepath.Join(n.dir, "bin", "systemctl")
			write(t, map[string]string{stub: "#!/bin/sh\ncase \"$*\" in\n\"is-active --quiet " + n.unit + "\") exit 3 ;;\n*) exit 0 ;;\nesac\n"})
			if err := os.Chmod(stub, 0o755); err != nil {
				t.Fatal(err)
			}
			_ = os.Remove(filepath.Join(n.dir, "gezond"))
			if out, err := n.run("restart-if-changed"); err != nil || strings.Contains(out, "gezond") {
				t.Fatalf("gestopte dienst: %v\n%s", err, out)
			}
		})
	}
}
