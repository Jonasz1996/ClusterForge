package httpapi

import (
	"context"
	"fmt"

	"github.com/Jonasz1996/clusterforge/internal/httpapi/gen"
)

// noiseAttentionMin: zoveel meldingen van één soort per dag is ruis.
const noiseAttentionMin = 50

// notifyNoiseAttention (backlog 200, verder op Jonas' punt 3 van 1/12): één
// soort melding kwam de laatste 24 uur meer dan noiseAttentionMin keer.
// Gedempte soorten en wat niet gedempt kan worden, tellen niet.
func (s *Server) notifyNoiseAttention(ctx context.Context) []gen.AttentionItem {
	if s.notify == nil {
		return nil
	}
	n, err := s.notify.Noise(ctx, 1)
	if err != nil {
		s.log.WarnContext(ctx, "meldingsruis voor Wat moet ik doen", "err", err)
		return nil
	}
	var list []string
	for _, src := range n.Sources {
		if src.Total > noiseAttentionMin && src.Mutable && !src.Muted {
			list = append(list, fmt.Sprintf("%s (%d)", src.Label, src.Total))
		}
	}
	if len(list) == 0 {
		return nil
	}
	help := fmt.Sprintf("Meer dan %d meldingen van één soort per dag is ruis: de belangrijke raken erin verloren. "+
		"Kijk bij Instellingen → Meldingen onder Ruis wat zo luid is. Los de oorzaak op, zet een drempel hoger, of demp de soort een tijd "+
		"(kritieke meldingen komen dan toch).", noiseAttentionMin)
	return []gen.AttentionItem{{Id: "notify-noise", Tone: gen.AttentionItemToneAmber, Count: len(list), Href: "/instellingen#meldingen",
		Title:  plural(len(list), "soort melding kwam", "soorten meldingen kwamen") + " de laatste 24 uur meer dan 50 keer",
		Detail: names(list), Help: &help}}
}
