package commands

import (
	"os/exec"
	"strings"
	"testing"
)

func TestStrict(t *testing.T) {
	const pre = strictPrelude
	for in, want := range map[string]string{
		"false\necho ok\n":                  pre + "false\necho ok\n",
		"#!/bin/bash\nfalse\n":              "#!/bin/bash\n" + pre + "false\n",
		"#!/usr/bin/env bash\nfalse\n":      "#!/usr/bin/env bash\n" + pre + "false\n",
		"#!/bin/sh":                         "#!/bin/sh\n" + pre,
		"#!/usr/bin/python3\nprint('x')\n":  "#!/usr/bin/python3\nprint('x')\n",
		"#!/usr/bin/env python3\nprint()\n": "#!/usr/bin/env python3\nprint()\n",
	} {
		if got := Strict(in); got != want {
			t.Errorf("Strict(%q) = %q, wil %q", in, got, want)
		}
	}
}

// TestStrictPipe: een fout vooraan in een pijp laat het script falen (geen
// "Gelukt" meer bij "apt-get upgrade | tail"), in bash en in sh.
func TestStrictPipe(t *testing.T) {
	for _, sh := range []string{"bash", "sh"} {
		path, err := exec.LookPath(sh)
		if err != nil {
			continue
		}
		out, err := exec.Command(path, "-c", Strict("false | cat\necho verder\n")).CombinedOutput()
		if strings.Contains(string(out), "verder") {
			// sh zonder pipefail (oude dash): dan is het zoals voorheen.
			if sh == "bash" {
				t.Errorf("%s: de pijp faalde niet: %v %s", sh, err, out)
			}
			continue
		}
		if err == nil {
			t.Errorf("%s: het script hoort te falen", sh)
		}
		if out, err := exec.Command(path, "-c", Strict("true | cat\necho ok\n")).CombinedOutput(); err != nil || strings.TrimSpace(string(out)) != "ok" {
			t.Errorf("%s: %v %s", sh, err, out)
		}
	}
}
