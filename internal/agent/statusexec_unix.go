//go:build unix

package agent

import (
	"errors"
	"os"
	"os/exec"
	"strconv"
	"syscall"
)

// setProcessGroup geeft het commando een eigen procesgroep, zodat een
// timeout ook zijn kinderen raakt.
func setProcessGroup(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
}

func killProcessGroup(pgid int) {
	if pgid > 1 {
		_ = syscall.Kill(-pgid, syscall.SIGKILL)
	}
}

// processGroupAlive zegt of er nog een levend proces in de groep zit (ook
// een in D-state). Zombies tellen niet: die wachten alleen op hun ouder.
func processGroupAlive(pgid int) bool {
	if pgid <= 1 {
		return false
	}
	err := syscall.Kill(-pgid, 0)
	if errors.Is(err, syscall.ESRCH) {
		return false
	}
	if _, serr := os.Stat("/proc/self/stat"); serr != nil {
		return err == nil || errors.Is(err, syscall.EPERM)
	}
	entries, rerr := os.ReadDir("/proc")
	if rerr != nil {
		return true
	}
	for _, e := range entries {
		if _, err := strconv.Atoi(e.Name()); err != nil {
			continue
		}
		data, err := os.ReadFile("/proc/" + e.Name() + "/stat")
		if err != nil {
			continue
		}
		if p, ok := parseProcStat(string(data)); ok && p.pgrp == pgid && p.state != 'Z' && p.state != 'X' {
			return true
		}
	}
	return false
}
