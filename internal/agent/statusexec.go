package agent

// Statuscommando's die kunnen blijven hangen. Een externe statuscommando
// (pvesh, pvesm, iscsiadm, zpool, mount, systemctl ...) kan in de kernel
// vastlopen: een kapotte iSCSI-sessie of NFS-mount laat elk proces dat
// ernaar kijkt in D-state hangen, en zo'n proces is niet te doden, ook niet
// met SIGKILL. Een timeout alleen helpt dan niet: elke volgende ronde start
// er één bij, en na een week staan er honderden.
//
// Daarom loopt elk statuscommando hier door:
//   - een eigen procesgroep, zodat een timeout ook de kinderen doodt (pvesh
//     start zelf iscsiadm, en dat kind bleef vroeger achter);
//   - een timeout, waarna de aanroeper meteen een fout krijgt, ook als het
//     proces niet wil sterven;
//   - singleflight per commando: dezelfde aanroep tegelijk deelt één
//     uitvoering, en zolang er van een vorige nog een proces bestaat, start
//     er geen nieuwe. De aanroeper krijgt dan een HungError;
//   - een waarschuwing in de facts (HungCommands), die de server als
//     Aandacht toont, in plaats van stilletjes processen op te stapelen.

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

const (
	// statusGrace is hoe lang een aanroeper na de timeout en de kill nog
	// wacht tot het proces weg is, voor hij het als hangend meldt.
	statusGrace = 5 * time.Second
	// statusRecheck is hoe vaak een hangend commando nagekeken wordt.
	statusRecheck = 30 * time.Second
	// statusMaxHungPerProgram: zoveel verschillende aanroepen van hetzelfde
	// programma mogen tegelijk hangen; daarna start dat programma niet meer
	// tot er een weg is. Zo stapelt ook een commando met wisselende
	// argumenten niet op.
	statusMaxHungPerProgram = 4
)

// HungError zegt dat een vorige aanroep van hetzelfde commando nog hangt,
// en dat er daarom geen nieuwe gestart is.
type HungError struct {
	Command string
	Since   time.Time
}

func (e *HungError) Error() string {
	return fmt.Sprintf("%s hangt sinds %s; de agent start het niet opnieuw zolang de vorige aanroep niet weg is",
		e.Command, e.Since.Local().Format("02/01 15:04"))
}

type statusFlight struct {
	key     string
	name    string
	display string
	started time.Time
	done    chan struct{}
	out     []byte
	stderr  []byte
	err     error
	// pgid is de procesgroep; hung of er na de timeout of het einde nog
	// een proces in zit. Beide onder statusTable.mu.
	pgid int
	hung bool
}

type statusTable struct {
	mu      sync.Mutex
	flights map[string]*statusFlight
	log     *slog.Logger
	// changed wordt opgeroepen als er een commando begint of ophoudt te
	// hangen, zodat de agent meteen nieuwe facts stuurt.
	changed func()
	// recheck en grace zijn er voor tests.
	recheck time.Duration
	grace   time.Duration
	// alive zegt of er nog een proces in de groep zit; nil gebruikt de
	// echte. Tests vervangen het.
	alive func(pgid int) bool
}

// statusCmds is de tabel van deze agent: er draait één agent per proces.
var statusCmds = newStatusTable()

func newStatusTable() *statusTable {
	return &statusTable{flights: map[string]*statusFlight{}, recheck: statusRecheck, grace: statusGrace}
}

// setStatusHooks zet het logboek en wat er moet gebeuren als er een
// commando begint of ophoudt te hangen.
func setStatusHooks(log *slog.Logger, changed func()) {
	statusCmds.mu.Lock()
	defer statusCmds.mu.Unlock()
	statusCmds.log, statusCmds.changed = log, changed
}

func statusDisplay(name string, args []string) string {
	s := strings.Join(append([]string{name}, args...), " ")
	if len(s) > 200 {
		s = s[:200] + "…"
	}
	return s
}

// statusOutput voert een statuscommando uit zoals exec.Cmd.Output, met
// timeout, singleflight en bewaking van hangende processen. stderr komt
// apart terug.
func statusOutput(ctx context.Context, timeout time.Duration, name string, args ...string) (stdout, stderr []byte, err error) {
	return statusCmds.run(ctx, timeout, name, args...)
}

// statusErr is statusOutput met de laatste regels van stderr als fout.
func statusErr(ctx context.Context, timeout time.Duration, name string, args ...string) ([]byte, error) {
	out, stderr, err := statusOutput(ctx, timeout, name, args...)
	if err != nil {
		var hung *HungError
		if !errors.As(err, &hung) {
			if msg := strings.TrimSpace(string(stderr)); msg != "" {
				err = errors.New(lastLines(msg, 3))
			}
		}
		return nil, err
	}
	return out, nil
}

func (t *statusTable) groupAlive(pgid int) bool {
	if t.alive != nil {
		return t.alive(pgid)
	}
	return processGroupAlive(pgid)
}

func (t *statusTable) run(ctx context.Context, timeout time.Duration, name string, args ...string) ([]byte, []byte, error) {
	key := name + "\x00" + strings.Join(args, "\x00")
	t.mu.Lock()
	if f := t.flights[key]; f != nil {
		if f.hung {
			t.mu.Unlock()
			return nil, nil, &HungError{Command: f.display, Since: f.started}
		}
		t.mu.Unlock()
		// Dezelfde aanroep loopt al: wacht op die uitvoering.
		select {
		case <-f.done:
			return f.out, f.stderr, f.err
		case <-ctx.Done():
			return nil, nil, ctx.Err()
		}
	}
	if f := t.hungProgram(name); f != nil {
		t.mu.Unlock()
		return nil, nil, &HungError{Command: f.display, Since: f.started}
	}
	if _, err := exec.LookPath(name); err != nil {
		t.mu.Unlock()
		return nil, nil, err
	}
	f := &statusFlight{key: key, name: name, display: statusDisplay(name, args), started: time.Now(), done: make(chan struct{})}
	t.flights[key] = f
	t.mu.Unlock()

	t.exec(ctx, timeout, f, args)
	return f.out, f.stderr, f.err
}

// hungProgram geeft een hangende aanroep van name als er al
// statusMaxHungPerProgram hangen. Onder t.mu.
func (t *statusTable) hungProgram(name string) *statusFlight {
	var first *statusFlight
	n := 0
	for _, f := range t.flights {
		if f.hung && f.name == name {
			n++
			if first == nil || f.started.Before(first.started) {
				first = f
			}
		}
	}
	if n >= statusMaxHungPerProgram {
		return first
	}
	return nil
}

func (t *statusTable) exec(ctx context.Context, timeout time.Duration, f *statusFlight, args []string) {
	var stdout, stderr bytes.Buffer
	cmd := exec.Command(f.name, args...)
	cmd.Env = append(os.Environ(), "LC_ALL=C")
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	setProcessGroup(cmd)
	// Een kind dat de pijp openhoudt, mag Wait niet tegenhouden.
	cmd.WaitDelay = 2 * time.Second
	if err := cmd.Start(); err != nil {
		t.finish(f, nil, nil, err, false)
		return
	}
	pgid := cmd.Process.Pid
	t.mu.Lock()
	f.pgid = pgid
	t.mu.Unlock()
	waited := make(chan error, 1)
	go func() { waited <- cmd.Wait() }()

	tctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	var err error
	timedOut, exited := false, true
	select {
	case err = <-waited:
		// Het commando zelf is goed geëindigd, maar een kind hield de
		// pijp open: de uitvoer tot dan telt.
		if errors.Is(err, exec.ErrWaitDelay) && cmd.ProcessState != nil && cmd.ProcessState.Success() {
			err = nil
		}
	case <-tctx.Done():
		timedOut = true
		killProcessGroup(pgid)
		select {
		case <-waited:
		case <-time.After(t.grace):
			// Wait loopt nog en schrijft misschien in de buffers.
			exited = false
		}
		err = fmt.Errorf("%s gaf na %s geen antwoord en is afgebroken", f.display, timeout.Round(time.Second))
		if ctx.Err() != nil && errors.Is(ctx.Err(), context.Canceled) {
			err = ctx.Err()
		}
	}
	// Kinderen die na het einde van het commando nog in de groep zitten
	// (pvesh dat zelf opgaf, maar iscsiadm niet), gaan ook weg.
	if !timedOut && t.groupAlive(pgid) {
		killProcessGroup(pgid)
		time.Sleep(100 * time.Millisecond)
	}
	if !exited {
		t.finish(f, nil, nil, err, true)
		return
	}
	// Zoals exec.Cmd.Output: stderr in de ExitError, voor wie die leest.
	var ee *exec.ExitError
	if errors.As(err, &ee) {
		ee.Stderr = stderr.Bytes()
	}
	t.finish(f, stdout.Bytes(), stderr.Bytes(), err, t.groupAlive(pgid))
}

// finish geeft het resultaat aan de wachtenden. Zit er nog een proces in de
// groep, dan blijft de aanroep als hangend staan tot het weg is.
func (t *statusTable) finish(f *statusFlight, out, stderr []byte, err error, stuck bool) {
	t.mu.Lock()
	f.out, f.stderr, f.err = out, stderr, err
	close(f.done)
	if !stuck {
		delete(t.flights, f.key)
		t.mu.Unlock()
		return
	}
	f.hung = true
	log, changed := t.log, t.changed
	t.mu.Unlock()
	if log != nil {
		log.Warn("statuscommando hangt; de agent start het niet opnieuw tot het weg is", "command", f.display, "since", f.started)
	}
	if changed != nil {
		changed()
	}
	go t.watch(f)
}

// watch kijkt een hangend commando na tot er geen proces meer van over is.
func (t *statusTable) watch(f *statusFlight) {
	for {
		time.Sleep(t.recheck)
		if t.groupAlive(f.pgid) {
			// Wat wel te doden is, gaat weg; een proces in D-state krijgt
			// het signaal zodra het uit de kernel terugkomt.
			killProcessGroup(f.pgid)
			continue
		}
		t.mu.Lock()
		if t.flights[f.key] == f {
			delete(t.flights, f.key)
		}
		log, changed := t.log, t.changed
		t.mu.Unlock()
		if log != nil {
			log.Info("hangend statuscommando is weg", "command", f.display, "since", f.started)
		}
		if changed != nil {
			changed()
		}
		return
	}
}

// hung geeft de hangende commando's voor de facts, de oudste eerst, met de
// processen die er nog van over zijn. Daarbij komen de processen in D-state
// die een vorige agent achterliet (na een herstart kent de tabel ze niet).
func (t *statusTable) hung(root string) []protocol.HungCommand {
	t.mu.Lock()
	var list []*statusFlight
	for _, f := range t.flights {
		if f.hung {
			list = append(list, f)
		}
	}
	t.mu.Unlock()
	slices.SortFunc(list, func(a, b *statusFlight) int { return a.started.Compare(b.started) })
	procs := scanProcs(root)
	var out []protocol.HungCommand
	known := map[int]bool{}
	for _, f := range list {
		h := protocol.HungCommand{Command: f.display, Since: f.started.UTC()}
		known[f.pgid] = true
		for _, p := range procs {
			if p.pgrp == f.pgid {
				h.Processes++
				if !slices.Contains(h.Programs, p.comm) {
					h.Programs = append(h.Programs, p.comm)
				}
			}
		}
		out = append(out, h)
	}
	if left := leftovers(procs, known); left != nil {
		out = append(out, *left)
	}
	return out
}

// HungCommands geeft de statuscommando's van deze agent die nu hangen.
func HungCommands() []protocol.HungCommand { return statusCmds.hung("") }

type procInfo struct {
	pid, ppid, pgrp int
	state           byte
	comm            string
	cgroup          string
}

// scanProcs leest /proc; op een systeem zonder /proc is de lijst leeg.
func scanProcs(root string) []procInfo {
	base := filepath.Join(root, "/proc")
	entries, err := os.ReadDir(base)
	if err != nil {
		return nil
	}
	var out []procInfo
	for _, e := range entries {
		pid, err := strconv.Atoi(e.Name())
		if err != nil {
			continue
		}
		data, err := os.ReadFile(filepath.Join(base, e.Name(), "stat"))
		if err != nil {
			continue
		}
		p, ok := parseProcStat(string(data))
		if !ok {
			continue
		}
		p.pid = pid
		if cg, err := os.ReadFile(filepath.Join(base, e.Name(), "cgroup")); err == nil {
			p.cgroup = strings.TrimSpace(string(cg))
		}
		out = append(out, p)
	}
	return out
}

// parseProcStat leest "pid (comm) S ppid pgrp ..." uit /proc/<pid>/stat.
// comm kan spaties en haakjes bevatten; het eindigt bij de laatste ')'.
func parseProcStat(s string) (procInfo, bool) {
	open, end := strings.IndexByte(s, '('), strings.LastIndexByte(s, ')')
	if open < 0 || end < open {
		return procInfo{}, false
	}
	f := strings.Fields(s[end+1:])
	if len(f) < 3 || len(f[0]) != 1 {
		return procInfo{}, false
	}
	ppid, err1 := strconv.Atoi(f[1])
	pgrp, err2 := strconv.Atoi(f[2])
	if err1 != nil || err2 != nil {
		return procInfo{}, false
	}
	return procInfo{comm: s[open+1 : end], state: f[0][0], ppid: ppid, pgrp: pgrp}, true
}

// leftovers vat de processen samen die in D-state hangen, in de cgroup
// van deze agent zitten, wees zijn (ouder init) en bij geen bekend
// hangend commando horen: wat een vorige agent achterliet. In de
// cgroup van cf-agent hoort niets anders te hangen.
func leftovers(procs []procInfo, known map[int]bool) *protocol.HungCommand {
	self := os.Getpid()
	var cg string
	for _, p := range procs {
		if p.pid == self {
			cg = p.cgroup
		}
	}
	if cg == "" {
		return nil
	}
	h := protocol.HungCommand{Command: "achtergebleven processen van een vorige agent"}
	for _, p := range procs {
		if p.state != 'D' || p.ppid != 1 || p.cgroup != cg || known[p.pgrp] {
			continue
		}
		h.Processes++
		if !slices.Contains(h.Programs, p.comm) {
			h.Programs = append(h.Programs, p.comm)
		}
	}
	if h.Processes == 0 {
		return nil
	}
	return &h
}
