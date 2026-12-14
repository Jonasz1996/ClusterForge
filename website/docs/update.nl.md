# Bijwerken

ClusterForge volgt [semantic versioning](https://semver.org/lang/nl/): een **patch** (1.2.**3**) herstelt alleen, een **minor** (1.**3**.0) voegt functies toe met automatische databasemigraties, een **major** (**2**.0.0) vraagt handwerk dat de release-notes beschrijven. Lees eerst de [wijzigingen](https://github.com/<org>/<repo>/blob/main/CHANGELOG.md).

## Vanuit de webinterface (aangeraden)

Instellingen → Over & updates toont de versie die draait, kijkt naar nieuwe releases (zodra je een release-URL instelt) en toont hun notes. **Bijwerken naar vX.Y.Z** doet dan:

1. een dump van de database en een kopie van `.env` en het compose-bestand in `/root/cf-backup`,
2. het nieuwe image en het compose-bestand van die versie ophalen,
3. de stack herstarten en wachten op de gezondheidscontrole met de nieuwe versie,
4. alles terugdraaien, ook de database als er migraties liepen, als de nieuwe versie niet gezond wordt.

Dat vraagt de ClusterForge-agent op de machine waar de server draait (Nodes → Agent installeren, op die machine zelf). Zonder: gebruik de commandoregel.

## Op de commandoregel

```sh
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo sh -s -- update
# of een bepaalde versie:
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo sh -s -- update v1.3.0
```

Het nieuwe image brengt zijn eigen updatescript mee (`clusterforge-server update-script`), zodat back-up, gezondheidscontrole en terugdraaien altijd bij die versie passen.

## ClusterForge als eigen cluster

Draait ClusterForge als eigen HA-cluster (template `clusterforge`), dan is het **beheerd door ClusterForge**: Over & updates toont geen knop maar de exacte stappen. Werk bij via Instellingen → ClusterForge zelf: vul de tag in, druk **Controleren**, bevestig met je code en druk **Bijwerken**. Eerst halen de andere nodes het image, daarna werkt de VIP-node bij.

## Agents

Na een serverupdate werken de agents zichzelf bij (Nodes → Agents bijwerken; productienodes alleen met het vinkje "Ook productie").

Oudere agents worden geweigerd met "update agent"; zie [Agents](agents.md#compatibiliteit-agent-en-server).
