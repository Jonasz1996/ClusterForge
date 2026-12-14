# Updating

ClusterForge uses [semantic versioning](https://semver.org/): a **patch** (1.2.**3**) only fixes things, a **minor** (1.**3**.0) adds features with automatic database migrations, a **major** (**2**.0.0) needs manual steps that the release notes describe. Read the [changelog](https://github.com/<org>/<repo>/blob/main/CHANGELOG.md) first.

## From the web interface (recommended)

Settings → About & updates shows the running version, checks for new releases (once you set a release URL) and shows their notes. **Update to vX.Y.Z** then:

1. dumps the database and copies `.env` and the compose file to `/root/cf-backup`,
2. pulls the new image and the compose file of that version,
3. restarts the stack and waits for the health check with the new version,
4. rolls everything back — including the database when migrations ran — if the new version is not healthy.

This needs the ClusterForge agent on the machine that runs the server (Nodes → Install agent, on that machine itself). Without it, use the command line.

## From the command line

```sh
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo sh -s -- update
# or a specific version:
curl -fsSL https://github.com/<org>/<repo>/releases/latest/download/install.sh | sudo sh -s -- update v1.3.0
```

The new image brings its own update script (`clusterforge-server update-script`), so backup, health check and rollback always match that version.

## ClusterForge as its own cluster

When ClusterForge runs as its own HA cluster (template `clusterforge`), it is **managed by ClusterForge**: About & updates shows no update button but the exact steps. Update from Settings → ClusterForge itself: fill in the tag, press **Check**, confirm with your code and press **Update**. The other nodes fetch the image first, then the VIP node updates.

## Agents

After a server update, agents update themselves (Nodes → Update agents; production nodes only with the "Also production" checkbox).

Older agents are refused with "update agent"; see [Agents](agents.md#compatibility-between-agent-and-server).
