package httpapi

import (
	"net/http"
	"testing"
)

// Backlog 122: /self/routes zegt wanneer /metrics het laatst gelezen werd.
func TestMetricsRead(t *testing.T) {
	_, c := adminClient(t)
	var out struct {
		MetricsRead *struct {
			At    string `json:"at"`
			Token string `json:"token"`
		} `json:"metrics_read"`
	}
	if s := c.do("GET", "/api/v1/self/routes", nil, &out); s != http.StatusOK || out.MetricsRead != nil {
		t.Fatalf("voor: %d %+v", s, out.MetricsRead)
	}
	var tok struct {
		Token string `json:"token"`
	}
	if s := c.do("POST", "/api/v1/api-tokens", map[string]any{"name": "prometheus", "scopes": []string{"metrics"}}, &tok); s != http.StatusCreated {
		t.Fatalf("token: %d", s)
	}
	if s, _ := getBody(t, c.base+"/api/v1/metrics", tok.Token); s != http.StatusOK {
		t.Fatalf("metrics: %d", s)
	}
	if s := c.do("GET", "/api/v1/self/routes", nil, &out); s != http.StatusOK || out.MetricsRead == nil || out.MetricsRead.Token != "prometheus" || out.MetricsRead.At == "" {
		t.Fatalf("na: %d %+v", s, out.MetricsRead)
	}
}
