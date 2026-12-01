// Package capacity is de capaciteitsplanning (backlog 4, idee van Jonas):
// elke dag de bezetting van de bestandssystemen van de nodes en van de
// Proxmox-opslag, en per schijf de trend: hoeveel groeit hij per week en
// wanneer zit hij vol. Wat binnen het gekozen aantal weken vol zit, komt
// op het overzicht.
package capacity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Jonasz1996/clusterforge/pkg/protocol"
)

const (
	// Every is hoe vaak de bezetting gelezen wordt; per dag telt de laatste.
	Every = time.Hour
	// Window is hoeveel dagen de trend gebruikt.
	Window = 60
	// MinPoints en MinSpanDays: zonder genoeg metingen geen voorspelling.
	MinPoints   = 5
	MinSpanDays = 4
	// keepDays: oudere metingen vallen weg (alleen metingen van de trend).
	keepDays = 400
	// minSize: kleinere bestandssystemen (boot, efi) tellen niet.
	minSize = 512 << 20
)

// Kinds.
const (
	KindNode    = "node"
	KindStorage = "storage"
)

// skipTypes zijn bestandssystemen zonder echte schijf eronder.
var skipTypes = []string{"tmpfs", "devtmpfs", "overlay", "squashfs", "ramfs", "nsfs", "fuse.lxcfs"}

type Service struct {
	pool *pgxpool.Pool
	log  *slog.Logger
	Now  func() time.Time
}

func NewService(pool *pgxpool.Pool, log *slog.Logger) *Service {
	return &Service{pool: pool, log: log, Now: time.Now}
}

// Loop leest de bezetting elk uur, de eerste keer na een minuut.
func (s *Service) Loop(ctx context.Context) {
	select {
	case <-ctx.Done():
		return
	case <-time.After(time.Minute):
	}
	t := time.NewTicker(Every)
	defer t.Stop()
	for {
		if err := s.Collect(ctx); err != nil && ctx.Err() == nil {
			s.log.Warn("capaciteit meten mislukt", "err", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

type sample struct {
	kind, key, label, location, href string
	used, size                       int64
}

// Collect bewaart de bezetting van vandaag.
func (s *Service) Collect(ctx context.Context) error {
	var all []sample
	rows, err := s.pool.Query(ctx, `SELECT n.id::text, n.hostname, coalesce(c.name, ''), f.facts
		FROM node_facts f JOIN nodes n ON n.id = f.node_id LEFT JOIN clusters c ON c.id = n.cluster_id`)
	if err != nil {
		return err
	}
	for rows.Next() {
		var id, host, cluster string
		var raw []byte
		if err := rows.Scan(&id, &host, &cluster, &raw); err != nil {
			rows.Close()
			return err
		}
		var f struct {
			Filesystems []protocol.Filesystem `json:"filesystems"`
		}
		if json.Unmarshal(raw, &f) != nil {
			continue
		}
		for _, fs := range f.Filesystems {
			if fs.SizeBytes < minSize || slices.Contains(skipTypes, fs.Type) {
				continue
			}
			all = append(all, sample{KindNode, id + ":" + fs.Mount, host + " " + fs.Mount, cluster, "/nodes/detail?id=" + id,
				int64(fs.UsedBytes), int64(fs.SizeBytes)})
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	// Proxmox-opslag uit de laatste sync. Gedeelde opslag staat bij elke
	// host; die telt één keer.
	rows, err = s.pool.Query(ctx, `SELECT r.connection_id::text, pc.name, r.pve_node, r.name, coalesce(r.data->>'shared', '0'),
		(r.data->>'disk')::float8, (r.data->>'maxdisk')::float8
		FROM proxmox_resources r JOIN proxmox_connections pc ON pc.id = r.connection_id
		WHERE r.type = 'storage' AND coalesce(r.data->>'maxdisk', '0')::float8 > 0 AND coalesce(r.data->>'status', 'available') = 'available'
		ORDER BY r.connection_id, r.name, r.pve_node`)
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for rows.Next() {
		var conn, connName, node, name, shared string
		var used, size float64
		if err := rows.Scan(&conn, &connName, &node, &name, &shared, &used, &size); err != nil {
			rows.Close()
			return err
		}
		key, loc := conn+":"+node+":"+name, connName+" · "+node
		if shared == "1" {
			key, loc = conn+":"+name, connName+" · gedeeld"
		}
		if seen[key] || size < minSize {
			continue
		}
		seen[key] = true
		all = append(all, sample{KindStorage, key, name, loc, "/proxmox/opslag", int64(used), int64(size)})
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	day := s.Now().Format("2006-01-02")
	for _, x := range all {
		if _, err := s.pool.Exec(ctx, `INSERT INTO capacity_history (kind, key, day, label, location, href, used_bytes, size_bytes)
			VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8)
			ON CONFLICT (kind, key, day) DO UPDATE SET label = EXCLUDED.label, location = EXCLUDED.location, href = EXCLUDED.href,
			used_bytes = EXCLUDED.used_bytes, size_bytes = EXCLUDED.size_bytes`,
			x.kind, x.key, day, x.label, x.location, x.href, x.used, x.size); err != nil {
			return err
		}
	}
	_, err = s.pool.Exec(ctx, `DELETE FROM capacity_history WHERE day < $1::date - $2::int`, day, keepDays)
	return err
}

// Point is één dag.
type Point struct {
	Day  time.Time `json:"day"`
	Used int64     `json:"used_bytes"`
	Size int64     `json:"size_bytes"`
}

// Item is één schijf met zijn trend.
type Item struct {
	Kind     string  `json:"kind"`
	Key      string  `json:"key"`
	Label    string  `json:"label"`
	Location string  `json:"location"`
	Href     string  `json:"href"`
	Used     int64   `json:"used_bytes"`
	Size     int64   `json:"size_bytes"`
	Percent  float64 `json:"percent"`
	// PerWeek is de groei per week in bytes volgens de trend; nil zonder
	// genoeg metingen.
	PerWeek *float64 `json:"per_week_bytes"`
	// DaysLeft is over hoeveel dagen hij vol zit; nil als hij niet groeit of
	// er te weinig metingen zijn.
	DaysLeft *float64 `json:"days_left"`
	// Soon: vol binnen het gekozen aantal weken.
	Soon   bool    `json:"soon"`
	Points []Point `json:"points"`
}

// Trend is de kleinste-kwadratenlijn door de metingen: groei per dag en
// dagen tot vol vanaf de laatste meting. ok is false met te weinig
// metingen.
func Trend(pts []Point) (perDay float64, daysLeft *float64, ok bool) {
	if len(pts) < MinPoints {
		return 0, nil, false
	}
	first, last := pts[0], pts[len(pts)-1]
	if last.Day.Sub(first.Day) < MinSpanDays*24*time.Hour {
		return 0, nil, false
	}
	var sx, sy, sxx, sxy float64
	n := float64(len(pts))
	for _, p := range pts {
		x := p.Day.Sub(first.Day).Hours() / 24
		y := float64(p.Used)
		sx, sy, sxx, sxy = sx+x, sy+y, sxx+x*x, sxy+x*y
	}
	den := n*sxx - sx*sx
	if den == 0 {
		return 0, nil, false
	}
	perDay = (n*sxy - sx*sy) / den
	if perDay > 0 {
		free := float64(last.Size - last.Used)
		d := math.Max(0, free/perDay)
		daysLeft = &d
	}
	return perDay, daysLeft, true
}

// Weeks geeft de drempel in weken.
func (s *Service) Weeks(ctx context.Context) (int, error) {
	var w int
	err := s.pool.QueryRow(ctx, `SELECT full_weeks FROM capacity_settings`).Scan(&w)
	return w, err
}

// ErrWeeks: de drempel ligt buiten 1 tot 52 weken.
var ErrWeeks = errors.New("kies tussen 1 en 52 weken")

// SetWeeks bewaart de drempel.
func (s *Service) SetWeeks(ctx context.Context, w int) error {
	if w < 1 || w > 52 {
		return ErrWeeks
	}
	_, err := s.pool.Exec(ctx, `UPDATE capacity_settings SET full_weeks = $1, updated_at = now()`, w)
	return err
}

// List geeft elke schijf met een meting in de laatste twee dagen, wat het
// eerst vol zit bovenaan.
func (s *Service) List(ctx context.Context) ([]Item, int, error) {
	weeks, err := s.Weeks(ctx)
	if err != nil {
		return nil, 0, err
	}
	now := s.Now()
	rows, err := s.pool.Query(ctx, `SELECT h.kind, h.key, h.day, h.label, h.location, h.href, h.used_bytes, h.size_bytes
		FROM capacity_history h
		WHERE h.day >= $1::date - $2::int
		AND EXISTS (SELECT 1 FROM capacity_history r WHERE r.kind = h.kind AND r.key = h.key AND r.day >= $1::date - 2)
		ORDER BY h.kind, h.key, h.day`, now.Format("2006-01-02"), Window)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var out []Item
	var cur *Item
	for rows.Next() {
		var it Item
		var p Point
		if err := rows.Scan(&it.Kind, &it.Key, &p.Day, &it.Label, &it.Location, &it.Href, &p.Used, &p.Size); err != nil {
			return nil, 0, err
		}
		if cur == nil || cur.Kind != it.Kind || cur.Key != it.Key {
			out = append(out, it)
			cur = &out[len(out)-1]
		}
		cur.Label, cur.Location, cur.Href = it.Label, it.Location, it.Href
		cur.Points = append(cur.Points, p)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	for i := range out {
		it := &out[i]
		last := it.Points[len(it.Points)-1]
		it.Used, it.Size = last.Used, last.Size
		if last.Size > 0 {
			it.Percent = 100 * float64(last.Used) / float64(last.Size)
		}
		if perDay, left, ok := Trend(it.Points); ok {
			w := perDay * 7
			it.PerWeek, it.DaysLeft = &w, left
			it.Soon = left != nil && *left <= float64(weeks*7)
		}
	}
	slices.SortStableFunc(out, func(a, b Item) int {
		da, db := math.Inf(1), math.Inf(1)
		if a.DaysLeft != nil {
			da = *a.DaysLeft
		}
		if b.DaysLeft != nil {
			db = *b.DaysLeft
		}
		switch {
		case da < db:
			return -1
		case da > db:
			return 1
		case a.Percent > b.Percent:
			return -1
		case a.Percent < b.Percent:
			return 1
		}
		return strings.Compare(a.Label, b.Label)
	})
	return out, weeks, nil
}

// DaysText zegt "over 3 dagen" of "over 5 weken".
func DaysText(d float64) string {
	switch {
	case d < 1:
		return "binnen een dag"
	case d < 14:
		n := int(math.Round(d))
		if n == 1 {
			return "over 1 dag"
		}
		return fmt.Sprintf("over %d dagen", n)
	}
	return fmt.Sprintf("over %d weken", int(math.Round(d/7)))
}
