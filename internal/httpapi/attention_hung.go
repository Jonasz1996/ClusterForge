package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
	"github.com/Jonasz1996/clusterforge/internal/store"
	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

// Hangende statuscommando's: de agent meldt in zijn facts welke
// statuscommando's (pvesh, iscsiadm, zpool, mount ...) in de kernel
// vastzitten. Hij start ze niet opnieuw tot ze weg zijn; hier staat één
// regel per node, zodat het opvalt in plaats van dat er stil processen
// bijkomen.

const hungHelp = "Een statuscommando van de agent zit vast in de kernel (D-state). Dat proces is niet te doden, ook niet met kill -9: " +
	"het wacht op opslag die niet antwoordt, meestal een vastgelopen iSCSI-sessie, NFS-mount of ZFS-pool. " +
	"De agent start dat commando niet opnieuw zolang het hangt, dus het aantal processen groeit niet meer; de rest van de agent werkt gewoon. " +
	"Oplossen doe je bij de opslag: kijk op de node met 'iscsiadm -m session -P 1' of 'cat /proc/mounts' welke sessie of mount vastzit, " +
	"herstel of log die uit (iscsiadm -m node -u) of ontkoppel ze geforceerd (umount -f -l). Lukt dat niet, dan helpt alleen een herstart van de node. " +
	"Zodra de processen weg zijn, verdwijnt deze melding vanzelf."

func (s *Server) hungAttention(ctx context.Context) []gen.AttentionItem {
	rows, err := s.q.ListHungCommandFacts(ctx)
	if err != nil {
		s.log.WarnContext(ctx, "hangende statuscommando's", "err", err)
		return nil
	}
	return hungItems(rows)
}

func hungItems(rows []store.ListHungCommandFactsRow) []gen.AttentionItem {
	var items []gen.AttentionItem
	for _, r := range rows {
		var list []protocol.HungCommand
		if err := json.Unmarshal(r.HungCommands, &list); err != nil || len(list) == 0 {
			continue
		}
		procs := 0
		var programs, lines []string
		for _, h := range list {
			procs += h.Processes
			for _, p := range h.Programs {
				if !slices.Contains(programs, p) {
					programs = append(programs, p)
				}
			}
			line := h.Command
			if !h.Since.IsZero() {
				line += " (sinds " + h.Since.In(time.Local).Format("02/01 15:04") + ")"
			}
			if h.Processes > 0 {
				line += fmt.Sprintf(": %s", plural(h.Processes, "proces", "processen"))
			}
			lines = append(lines, line)
		}
		what := strings.Join(programs, ", ")
		if what == "" {
			what = list[0].Command
		}
		title := "Statuscommando hangt op " + r.Hostname + " (" + what
		if procs > 0 {
			title += ", " + plural(procs, "proces", "processen")
		}
		title += ")"
		help := hungHelp
		items = append(items, gen.AttentionItem{
			Id: "agent-hung-" + r.ID.String(), Tone: gen.AttentionItemToneAmber, Count: 1,
			Title: title, Detail: strings.Join(lines, " · "), Help: &help,
			Href: "/nodes/detail?id=" + r.ID.String(),
		})
	}
	return items
}
