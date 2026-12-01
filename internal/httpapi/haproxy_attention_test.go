package httpapi

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/Jonasz1996/clusterforge/internal/haproxymon"
)

func TestHAProxyAttention(t *testing.T) {
	s := &Server{haproxy: haproxymon.NewService(nil, nil, nil)}
	if got := s.haproxyAttention(); got != nil {
		t.Fatalf("leeg: %+v", got)
	}
	id := uuid.New()
	s.haproxy.Store(id, "db-01", []haproxymon.Server{{Backend: "primary", Server: "db-03", Status: "DOWN", Check: "L7TOUT"}})
	got := s.haproxyAttention()
	if len(got) != 1 || got[0].Tone != "amber" || !strings.Contains(got[0].Detail, "db-03 in primary op db-01 (DOWN, L7TOUT)") || got[0].Href != "/nodes/detail?id="+id.String() {
		t.Fatalf("%+v", got)
	}
	s.haproxy.Store(uuid.New(), "db-02", []haproxymon.Server{{Backend: "galera", Server: "db-01", Status: "DOWN", Check: "L4CON", BackendDown: true}})
	if got := s.haproxyAttention(); got[0].Tone != "red" || got[0].Count != 2 {
		t.Fatalf("rood: %+v", got)
	}
}
