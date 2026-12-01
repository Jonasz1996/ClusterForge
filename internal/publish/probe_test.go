package publish

import (
	"testing"
	"time"
)

func TestOtherApps(t *testing.T) {
	mk := func(id int, name, svc string) HostView {
		return HostView{ID: id, Enabled: true, Domains: []string{name + ".jbogaert.be"}, ForwardScheme: "http", ForwardHost: "192.168.114.160", ForwardPort: 80, ServiceName: svc}
	}
	hosts := []HostView{mk(1, "cssthema", "cssthema"), mk(2, "wordpress", "cssthema"), mk(3, "media", "cssthema"),
		{ID: 4, Enabled: true, Domains: []string{"home.jbogaert.be"}, ForwardHost: "10.0.0.1", ForwardPort: 80}}
	otherApps(hosts, Probes{"http://192.168.114.160:80/": {Status: 200, Title: "cssthema", At: time.Now()}})
	if hosts[0].OtherApp != "" || hosts[1].OtherApp != "cssthema" || hosts[2].OtherApp != "cssthema" || hosts[3].OtherApp != "" {
		t.Fatalf("andere dienst: %q %q %q %q", hosts[0].OtherApp, hosts[1].OtherApp, hosts[2].OtherApp, hosts[3].OtherApp)
	}
	// Geen enkele naam past (algemene titel): niets markeren.
	hosts = []HostView{mk(1, "a1", ""), mk(2, "b2", "")}
	otherApps(hosts, Probes{"http://192.168.114.160:80/": {Status: 200, Title: "Login", At: time.Now()}})
	if hosts[0].OtherApp != "" || hosts[1].OtherApp != "" {
		t.Fatal("algemene titel gaf toch een melding")
	}
}

// TestWrongPage: één host waarvan het doel de pagina van een andere host
// toont (testronde 30/11, punt 6: fittrackee).
func TestWrongPage(t *testing.T) {
	mk := func(id int, name, host string, port int) HostView {
		return HostView{ID: id, Enabled: true, Domains: []string{name + ".jbogaert.be"}, ForwardScheme: "http", ForwardHost: host, ForwardPort: port}
	}
	hosts := []HostView{mk(1, "fittrackee", "192.168.105.10", 5000), mk(2, "jellyfin", "192.168.113.144", 8096), mk(3, "home", "10.0.0.5", 80),
		mk(4, "wiki", "192.168.103.240", 9000)}
	now := time.Now()
	wrongPage(hosts, Probes{
		"http://192.168.105.10:5000/":  {Status: 200, Title: "Jellyfin", At: now},
		"http://192.168.113.144:8096/": {Status: 200, Title: "Jellyfin", At: now},
		"http://10.0.0.5:80/":          {Status: 200, Title: "Login", At: now},
		"http://192.168.103.240:9000/": {Status: 302, Title: "jellyfin", At: now},
	}, "http://192.168.103.240:9000")
	if hosts[0].OtherApp != "Jellyfin" || len(hosts[0].Problems) != 1 || hosts[1].OtherApp != "" || hosts[2].OtherApp != "" || hosts[3].OtherApp != "" {
		t.Fatalf("%q %q %q %q %+v", hosts[0].OtherApp, hosts[1].OtherApp, hosts[2].OtherApp, hosts[3].OtherApp, hosts[0].Problems)
	}
}
