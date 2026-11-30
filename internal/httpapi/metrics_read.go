package httpapi

import (
	"sync/atomic"
	"time"
)

// metricsRead is wanneer /metrics het laatst gelezen werd en met welk
// token (backlog 122). Alleen in het geheugen van deze server.
type metricsRead struct {
	At    time.Time
	Token string
}

// metricsReads houdt de laatste lezing bij; de nulwaarde is bruikbaar.
type metricsReads struct{ last atomic.Pointer[metricsRead] }

func (m *metricsReads) note(token string, at time.Time) {
	m.last.Store(&metricsRead{At: at, Token: token})
}

// get geeft de laatste lezing, of nil als /metrics nog niet gelezen werd.
func (m *metricsReads) get() *metricsRead { return m.last.Load() }
