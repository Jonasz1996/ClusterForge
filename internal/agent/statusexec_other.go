//go:build !unix

package agent

import "os/exec"

func setProcessGroup(*exec.Cmd)  {}
func killProcessGroup(int)       {}
func processGroupAlive(int) bool { return false }
