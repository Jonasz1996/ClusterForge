package httpapi

import (
	"sort"
	"sync"
	"time"
)

// dataReads telt per tabel hoe vaak /api/v1/data gelezen werd en wanneer
// het laatst (backlog 217), zodat Prometheus ziet of Power BI nog ververst.
// Alleen in het geheugen van deze server; de nulwaarde is bruikbaar.
type dataReads struct {
	mu sync.Mutex
	by map[string]*dataRead
}

type dataRead struct {
	n    int64
	last time.Time
	// cut (backlog 227): antwoorden die op dataMaxRows afgekapt werden.
	cut int64
}

func (d *dataReads) note(table string, at time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.by == nil {
		d.by = map[string]*dataRead{}
	}
	r := d.by[table]
	if r == nil {
		r = &dataRead{}
		d.by[table] = r
	}
	r.n++
	r.last = at
}

// truncated telt een afgekapt antwoord (na note voor dezelfde tabel).
func (d *dataReads) truncated(table string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if r := d.by[table]; r != nil {
		r.cut++
	}
}

// write schrijft de tellers; zonder lezingen staat er niets.
func (d *dataReads) write(m *promWriter) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if len(d.by) == 0 {
		return
	}
	names := make([]string, 0, len(d.by))
	for k := range d.by {
		names = append(names, k)
	}
	sort.Strings(names)
	m.help("clusterforge_data_reads_total", "counter", "Lezingen van /api/v1/data per tabel sinds de start van deze server.")
	for _, k := range names {
		m.line("clusterforge_data_reads_total", map[string]string{"table": k}, float64(d.by[k].n))
	}
	m.help("clusterforge_data_truncated_total", "counter", "Antwoorden van /api/v1/data die op 50.000 rijen afgekapt werden; vraag een kortere periode.")
	for _, k := range names {
		m.line("clusterforge_data_truncated_total", map[string]string{"table": k}, float64(d.by[k].cut))
	}
	m.help("clusterforge_data_last_read_timestamp_seconds", "gauge", "Wanneer deze tabel het laatst gelezen werd (Unix-tijd).")
	for _, k := range names {
		m.line("clusterforge_data_last_read_timestamp_seconds", map[string]string{"table": k}, float64(d.by[k].last.Unix()))
	}
}
