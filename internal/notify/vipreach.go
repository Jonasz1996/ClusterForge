package notify

import "github.com/Jonasz1996/clusterforge/internal/audit"

// VIPReachActions zijn de meldingen van de plugin vip-bereik (incident
// 13/12: verouderde ARP-entry op de router na een VIP-overname).
var VIPReachActions = []string{"vipreach.garp_fixed", "vipreach.unreachable", "vipreach.reachable"}

func vipReachMessage(e audit.Entry) (Message, bool) {
	str := func(k string) string { v, _ := e.Payload[k].(string); return v }
	addr, host, name := str("address"), str("hostname"), str("name")
	m := Message{Level: "warning"}
	switch e.Action {
	case "vipreach.garp_fixed":
		m.Title = "VIP " + addr + " (" + name + ") hersteld met een GARP"
		m.Body = "ClusterForge bereikte het VIP niet meer (TCP " + str("ports") + "), terwijl het op " + host +
			" wel antwoordde: waarschijnlijk had de router nog de MAC van de vorige houder. " + host +
			" stuurde een gratuitous ARP en het VIP is weer bereikbaar."
		m.Level, m.Tags = "info", []string{"wrench"}
	case "vipreach.unreachable":
		m.Title = "VIP " + addr + " (" + name + ") van buiten onbereikbaar"
		m.Body = "Het VIP antwoordt op de houder " + host + ", maar ClusterForge bereikt het niet (TCP " + str("ports") + ")."
		if b, _ := e.Payload["garp"].(bool); b {
			m.Body += " Een gratuitous ARP hielp niet."
		}
		if b, _ := e.Payload["no_arping"].(bool); b {
			m.Body += " arping ontbreekt op " + host + " en kon niet geïnstalleerd worden."
		}
		m.Body += " Kijk de ARP-tabel van de firewall na (OPNsense → Interfaces → Diagnostics → ARP Table) en of een andere node het adres nog heeft."
		m.Level, m.Tags = "critical", []string{"rotating_light"}
	case "vipreach.reachable":
		m.Title = "VIP " + addr + " (" + name + ") weer bereikbaar"
		m.Body = "ClusterForge bereikt het VIP weer van buiten (TCP " + str("ports") + ")."
		m.Level, m.Tags = "info", []string{"white_check_mark"}
	default:
		return m, false
	}
	return m, true
}
