//go:build unix

package agent

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestStatusExecOutput(t *testing.T) {
	tb := newStatusTable()
	out, _, err := tb.run(context.Background(), 5*time.Second, "sh", "-c", "echo hallo; echo fout >&2")
	if err != nil || strings.TrimSpace(string(out)) != "hallo" {
		t.Fatalf("out=%q err=%v", out, err)
	}
	_, stderr, err := tb.run(context.Background(), 5*time.Second, "sh", "-c", "echo kapot >&2; exit 3")
	if err == nil || strings.TrimSpace(string(stderr)) != "kapot" {
		t.Fatalf("stderr=%q err=%v", stderr, err)
	}
	if len(tb.flights) != 0 {
		t.Fatalf("flights blijven staan: %v", tb.flights)
	}
}

func TestStatusExecTimeoutKillsGroup(t *testing.T) {
	tb := newStatusTable()
	tb.grace = 2 * time.Second
	start := time.Now()
	// De kleinzoon (sleep) zit in dezelfde procesgroep en moet mee weg.
	_, _, err := tb.run(context.Background(), 200*time.Millisecond, "sh", "-c", "sleep 30 & wait")
	if err == nil || !strings.Contains(err.Error(), "geen antwoord") {
		t.Fatalf("err=%v", err)
	}
	if d := time.Since(start); d > 5*time.Second {
		t.Fatalf("duurde %s", d)
	}
	if len(tb.flights) != 0 {
		t.Fatal("een te doden commando mag niet als hangend blijven staan")
	}
	// Een volgende aanroep start gewoon.
	if out, _, err := tb.run(context.Background(), 5*time.Second, "echo", "weer"); err != nil || strings.TrimSpace(string(out)) != "weer" {
		t.Fatalf("out=%q err=%v", out, err)
	}
}

func TestStatusExecLeftoverChildKilled(t *testing.T) {
	tb := newStatusTable()
	var pgid int
	tb.alive = func(g int) bool { pgid = g; return processGroupAlive(g) }
	// sh stopt meteen, de achtergrond-sleep blijft: zoals pvesh dat opgeeft
	// terwijl iscsiadm blijft hangen.
	out, _, err := tb.run(context.Background(), 5*time.Second, "sh", "-c", "sleep 30 >/dev/null 2>&1 & echo klaar")
	if err != nil || strings.TrimSpace(string(out)) != "klaar" {
		t.Fatalf("out=%q err=%v", out, err)
	}
	if pgid == 0 || processGroupAlive(pgid) {
		t.Fatal("het achtergebleven kind is niet gedood")
	}
	if len(tb.flights) != 0 {
		t.Fatal("flight blijft staan")
	}
}

// Een proces in D-state is niet te doden. Dat bootsen we na met alive: de
// groep blijft "leven" tot de test hem loslaat.
func TestStatusExecHungBlocksNewCalls(t *testing.T) {
	tb := newStatusTable()
	tb.grace, tb.recheck = 100*time.Millisecond, 20*time.Millisecond
	var stuck atomic.Bool
	var first atomic.Int64
	stuck.Store(true)
	tb.alive = func(g int) bool {
		first.CompareAndSwap(0, int64(g))
		return int64(g) == first.Load() && stuck.Load()
	}
	var changes atomic.Int32
	tb.changed = func() { changes.Add(1) }

	_, _, err := tb.run(context.Background(), 100*time.Millisecond, "sleep", "5")
	if err == nil {
		t.Fatal("verwacht een timeout")
	}
	start := time.Now()
	_, _, err = tb.run(context.Background(), time.Minute, "sleep", "5")
	var hung *HungError
	if !errors.As(err, &hung) || !strings.Contains(hung.Command, "sleep 5") {
		t.Fatalf("verwacht HungError, kreeg %v", err)
	}
	if time.Since(start) > time.Second {
		t.Fatal("een hangend commando moet meteen geweigerd worden")
	}
	if h := tb.hung(""); len(h) != 1 || h[0].Command != "sleep 5" || h[0].Since.IsZero() {
		t.Fatalf("hung=%+v", h)
	}
	// Een ander commando loopt gewoon.
	if _, _, err := tb.run(context.Background(), 5*time.Second, "true"); err != nil {
		t.Fatal(err)
	}

	stuck.Store(false)
	deadline := time.Now().Add(3 * time.Second)
	for len(tb.hung("")) > 0 {
		if time.Now().After(deadline) {
			t.Fatal("hangend commando verdwijnt niet")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if changes.Load() != 2 {
		t.Fatalf("changed %d keer, verwacht 2 (begint en stopt met hangen)", changes.Load())
	}
	if _, _, err := tb.run(context.Background(), 5*time.Second, "sleep", "0"); err != nil {
		t.Fatalf("na het verdwijnen moet het weer starten: %v", err)
	}
}

func TestStatusExecMaxHungPerProgram(t *testing.T) {
	tb := newStatusTable()
	tb.grace, tb.recheck = 50*time.Millisecond, time.Hour
	tb.alive = func(int) bool { return true }
	for i := range statusMaxHungPerProgram {
		_, _, _ = tb.run(context.Background(), 50*time.Millisecond, "sleep", "5", strings.Repeat("x", i))
	}
	_, _, err := tb.run(context.Background(), time.Minute, "sleep", "5", "anders")
	var hung *HungError
	if !errors.As(err, &hung) {
		t.Fatalf("na %d hangende aanroepen moet sleep niet meer starten: %v", statusMaxHungPerProgram, err)
	}
}

func TestStatusExecSingleflight(t *testing.T) {
	tb := newStatusTable()
	var wg sync.WaitGroup
	outs := make([]string, 3)
	for i := range outs {
		wg.Go(func() {
			out, _, err := tb.run(context.Background(), 5*time.Second, "sh", "-c", "sleep 0.3; echo $$")
			if err != nil {
				t.Error(err)
			}
			outs[i] = strings.TrimSpace(string(out))
		})
		time.Sleep(20 * time.Millisecond)
	}
	wg.Wait()
	if outs[0] == "" || outs[0] != outs[1] || outs[1] != outs[2] {
		t.Fatalf("gelijktijdige aanroepen moeten één uitvoering delen: %v", outs)
	}
}

func TestParseProcStat(t *testing.T) {
	p, ok := parseProcStat("4242 (iscsi (adm) x) D 1 4100 4100 0 -1 4194560 120")
	if !ok || p.comm != "iscsi (adm) x" || p.state != 'D' || p.ppid != 1 || p.pgrp != 4100 {
		t.Fatalf("%+v %v", p, ok)
	}
	if _, ok := parseProcStat("kapot"); ok {
		t.Fatal("kapotte regel geaccepteerd")
	}
}

func TestLeftovers(t *testing.T) {
	self := os.Getpid()
	cg := "0::/system.slice/cf-agent.service"
	procs := []procInfo{
		{pid: self, ppid: 1, pgrp: self, state: 'S', comm: "cf-agent", cgroup: cg},
		{pid: 10, ppid: 1, pgrp: 10, state: 'D', comm: "iscsiadm", cgroup: cg},
		{pid: 11, ppid: 1, pgrp: 11, state: 'D', comm: "iscsiadm", cgroup: cg},
		{pid: 12, ppid: 1, pgrp: 50, state: 'D', comm: "iscsiadm", cgroup: cg},          // bekend
		{pid: 13, ppid: 1, pgrp: 13, state: 'D', comm: "iscsiadm", cgroup: "0::/other"}, // andere dienst
		{pid: 14, ppid: 1, pgrp: 14, state: 'S', comm: "sleep", cgroup: cg},             // geen D-state
		{pid: 15, ppid: self, pgrp: self, state: 'D', comm: "pvesh", cgroup: cg},        // kind van ons
	}
	h := leftovers(procs, map[int]bool{50: true})
	if h == nil || h.Processes != 2 || len(h.Programs) != 1 || h.Programs[0] != "iscsiadm" {
		t.Fatalf("%+v", h)
	}
	if leftovers(procs[:1], nil) != nil {
		t.Fatal("zonder achtergebleven processen geen regel")
	}
}

func TestStatusExecChildHoldsPipe(t *testing.T) {
	tb := newStatusTable()
	// sh eindigt meteen goed; de sleep houdt stdout open. Na WaitDelay
	// telt de uitvoer en is er geen fout.
	out, _, err := tb.run(context.Background(), 10*time.Second, "sh", "-c", "sleep 30 & echo ok")
	if err != nil || strings.TrimSpace(string(out)) != "ok" {
		t.Fatalf("out=%q err=%v", out, err)
	}
	if len(tb.flights) != 0 {
		t.Fatal("flight blijft staan")
	}
}
