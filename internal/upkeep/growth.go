package upkeep

import (
	"strings"
	"time"
)

// Grower is wat het hardst groeide tussen twee metingen, of zonder vorige
// meting het grootste.
type Grower struct {
	// Kind is "map" of "container".
	Kind  string `json:"kind"`
	Name  string `json:"name"`
	Bytes int64  `json:"bytes"`
	// Delta is de groei sinds Since; 0 zonder vorige meting.
	Delta int64      `json:"delta"`
	Since *time.Time `json:"since,omitempty"`
}

// Measurement is één meting na een beurt.
type Measurement struct {
	At     time.Time
	Result Result
}

// Biggest zoekt de grootste groeier: de diepste map die het grootste deel
// van de groei draagt, of een container als zijn schrijflaag het meest
// groeide (core dumps of logs in een container, zoals libretranslate die
// 44 GB core dumps in /app schreef; docker system df telt dat als
// "Containers"). prev mag nil zijn.
func Biggest(cur Measurement, prev *Measurement) (Grower, bool) {
	var before map[string]int64
	var ctrBefore map[string]int64
	if prev != nil {
		before, ctrBefore = usageMap(prev.Result.Dirs), usageMap(prev.Result.Containers)
	}
	delta := func(u Usage, old map[string]int64) int64 {
		if old == nil {
			return u.Bytes
		}
		return u.Bytes - old[u.Name]
	}
	// De mount zelf telt niet: die groeit altijd het meest.
	var best Usage
	var bestD int64
	for _, d := range cur.Result.Dirs {
		if d.Name == cur.Result.FullMount {
			continue
		}
		if v := delta(d, before); v > bestD {
			best, bestD = d, v
		}
	}
	// Dieper zoeken zolang een kind minstens 80 % van de groei draagt.
	for changed := true; changed && bestD > 0; {
		changed = false
		for _, d := range cur.Result.Dirs {
			if !strings.HasPrefix(d.Name, strings.TrimSuffix(best.Name, "/")+"/") {
				continue
			}
			if v := delta(d, before); v*5 >= bestD*4 && depth(d.Name) > depth(best.Name) {
				best, bestD, changed = d, v, true
			}
		}
	}
	var ctr Usage
	var ctrD int64
	for _, c := range cur.Result.Containers {
		if v := delta(c, ctrBefore); v > ctrD {
			ctr, ctrD = c, v
		}
	}
	g := Grower{Kind: "map", Name: best.Name, Bytes: best.Bytes, Delta: bestD}
	if ctrD > 0 && ctrD*5 >= bestD*4 {
		g = Grower{Kind: "container", Name: ctr.Name, Bytes: ctr.Bytes, Delta: ctrD}
	}
	if g.Name == "" {
		return Grower{}, false
	}
	if prev == nil {
		g.Delta = 0
	} else {
		at := prev.At
		g.Since = &at
	}
	return g, true
}

func usageMap(us []Usage) map[string]int64 {
	m := make(map[string]int64, len(us))
	for _, u := range us {
		m[u.Name] = u.Bytes
	}
	return m
}

func depth(p string) int { return strings.Count(strings.TrimSuffix(p, "/"), "/") }
