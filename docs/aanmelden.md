# Aanmelden: lokaal, 2FA en Authentik

ClusterForge kent twee manieren om aan te melden. De lokale login (gebruikersnaam, wachtwoord en code) werkt altijd. Authentik is een **extra** weg, nooit een vervanging: ligt Authentik, nginx of het netwerk ernaartoe plat, dan meld je gewoon lokaal aan. API-clients en extensies gebruiken altijd een token of de lokale login.

## Lokaal aanmelden

- Gebruikersnaam en wachtwoord, en de code uit je authenticator als tweestapsverificatie (2FA) aan staat. Zet 2FA aan bij **Instellingen → Tweestapsverificatie**.
- Acties op prod vragen standaard een geldige 2FA (**Instellingen → Prodacties**).
- Te veel mislukte pogingen blokkeren tijdelijk; zie **Instellingen → Login-blokkades**.
- Wachtwoord of authenticator kwijt: zie [Account herstellen](install-proxmox-lxc.md#account-herstellen-wachtwoord-of-authenticator-kwijt) (herstelcode en `clusterforge-server user reset`).

Staat Authentik aan, dan toont de loginpagina eerst de knop van Authentik, met daaronder **Lokaal inloggen (noodweg)**.

## Authentik instellen (beheerder)

**Instellingen → Inloggen via Authentik**:

| Veld | Wat |
| --- | --- |
| Issuer, client-ID en -geheim | van de OAuth2/OpenID-provider in Authentik; de redirect URI die Authentik moet kennen, staat erbij |
| Groep beheerders, groep kijkers | de rol volgt Authentik bij elke login; wie in geen van beide zit, komt niet binnen en zijn open sessies stoppen |
| Nieuwe accounts maken | een Authentik-gebruiker zonder account krijgt er een, maar **nooit** als de gebruikersnaam al bestaat |
| MFA van Authentik vertrouwen | elke Authentik-login telt als 2FA, ook zonder `mfa` in het token (alleen als de flow in Authentik MFA afdwingt) |
| Ook bij Authentik uitloggen | uitloggen in ClusterForge beëindigt ook de sessie bij Authentik |

ClusterForge koppelt **nooit vanzelf** op gebruikersnaam: een bestaand account koppelt alleen de gebruiker zelf.

## Je account koppelen

1. Meld je lokaal aan (gebruikersnaam, wachtwoord en code).
2. **Instellingen → Authentik koppelen → Koppelen aan Authentik…** en bevestig.
3. Meld je aan bij Authentik. De Authentik-gebruiker waarmee je dat doet, hoort voortaan bij dit account.

Je wachtwoord en code blijven werken. Ontkoppelen doe je op dezelfde kaart, met je lokale wachtwoord; je andere sessies worden dan afgemeld.

## Authentik weigert je

Zegt de loginpagina dat de gebruikersnaam al bestaat, dan toont ze meteen de lokale login. Meld je lokaal aan: je komt dan rechtstreeks bij **Authentik koppelen**. Bij een andere fout (geen groep, verlopen poging) werkt de lokale login ook altijd.

## Rollen

| Rol | Mag |
| --- | --- |
| **Beheerder** | alles: clusters, nodes, Toepassen, updates, instellingen, accounts |
| **Kijker** (alleen-lezen) | alles bekijken: overzicht, clusters, logboek, rapporten, Grafana-data; daarnaast alleen wat over zichzelf gaat: eigen wachtwoord, 2FA, sessies, voorkeuren en Authentik-koppeling, de assistent en uitleg vragen, Kubernetes-lessen en een kubeconfig die alleen leest |
| **Break-glass** | een beheerder die altijd lokaal blijft (zie hieronder) |

Een kijker kan niets wijzigen aan clusters, nodes of instellingen: elke andere wijzigende aanroep van de API vraagt de rol beheerder. Een test in de code (`TestViewerCannotWrite`) bewaakt dat bij elke nieuwe functie.

## Accounts beheren (beheerder)

**Instellingen → Accounts** toont per account de rol, of 2FA aan staat, of het aan Authentik gekoppeld is en wanneer het laatst aanmeldde. Elke knop vraagt je eigen wachtwoord (of je code als 2FA aan staat) en een bevestiging; niets wordt verwijderd.

| Knop | Wat |
| --- | --- |
| **Lokale gebruiker toevoegen → Aanmaken…** | nieuwe gebruiker als beheerder of alleen-lezen (kijker); je ziet één keer een tijdelijk wachtwoord dat 24 uur werkt, en bij de eerste login kiest de gebruiker een eigen wachtwoord en stelt 2FA in |
| **Beheerder… / Alleen-lezen…** | de rol wijzigen; niet je eigen rol en nooit de laatste beheerder |
| **Herstellen…** | wachtwoord of authenticator kwijt: tijdelijk wachtwoord (1 uur), 2FA opnieuw instellen, sessies afgemeld |
| **Uitschakelen… / Inschakelen…** | aanmelden blokkeren of weer toelaten; alles blijft bewaard |
| **Notitie…** | korte notitie bij het account (wie, waarvoor, waar het wachtwoord van break-glass offline ligt); geen wachtwoorden zelf |
| **Sessies** | de actieve sessies van dat account; **Afmelden…** stopt één verdachte sessie zonder het account uit te schakelen |
| **Break-glass…** | dit account wordt de noodweg (zie hieronder) |
| **Ontkoppelen…** | de Authentik-koppeling van een ander account losmaken; het lokale wachtwoord en de 2FA blijven, opnieuw koppelen doet de gebruiker zelf |

Staan Authentik-groepen ingesteld, dan zet de volgende Authentik-login van een gekoppeld account de rol opnieuw volgens die groepen.

## Break-glass: als Authentik plat ligt

Een break-glass-account is een apart lokaal beheerdersaccount dat je alleen in nood gebruikt. ClusterForge bewaakt dat het zo blijft: het is altijd beheerder, het kan nooit aan Authentik gekoppeld worden, de Authentik-groepen veranderen de rol niet, en elke login ermee geeft **altijd** een kritieke melding.

Instellen:

1. **Instellingen → Accounts → Lokale gebruiker toevoegen**: bijvoorbeeld `nood`, rol beheerder.
2. Meld in een privévenster aan met het tijdelijke wachtwoord en stel een sterk wachtwoord en 2FA in. Bewaar beide offline, los van je gewone telefoon (bijvoorbeeld op papier in de kluis en een tweede authenticator).
3. Terug als jezelf: **Break-glass…** bij `nood` en bevestig.

Gebruiken als Authentik plat ligt: open de loginpagina, kies **Lokaal inloggen (noodweg)** en meld aan met `nood`, wachtwoord en code. De kritieke melding die volgt, is verwacht. Zet daarna Authentik recht; je gewone lokale account werkt intussen ook gewoon.

Zonder webinterface, op de server in `/opt/clusterforge/deploy`:

```sh
docker compose exec server clusterforge-server user create nood -rol admin  # tijdelijk wachtwoord; eerste login: eigen wachtwoord + 2FA
docker compose exec server clusterforge-server user list                    # rol, 2FA, break-glass, Authentik, laatste login
docker compose exec server clusterforge-server user break-glass nood aan    # of uit
docker compose exec server clusterforge-server db selfheal zabbix notify   # MariaDB-zelfherstel: auto, notify of off
docker compose exec -it server clusterforge-server user reset -gebruiker nood   # tijdelijk wachtwoord, 2FA opnieuw
```

Testen: meld elke drie maanden eens aan met het account. **Wat moet ik doen** toont een punt als Authentik aan staat en er geen break-glass-account is, als het geen 2FA heeft, of als er 90 dagen niet mee aangemeld is.

## Overstappen naar Authentik (stappenplan)

De lokale login blijft na de overstap gewoon werken; Authentik komt erbij. Doe het in deze volgorde, dan is er op elk moment een weg terug.

1. **Eerst de noodweg.** Maak een break-glass-account aan en test het ([Break-glass](#break-glass-als-authentik-plat-ligt)). Zet 2FA aan op elk beheerdersaccount (**Wat moet ik doen** toont wie nog geen heeft).
2. **Accounts klaarzetten.** Maak voor elke persoon een eigen lokaal account met de juiste rol (**Instellingen → Accounts → Lokale gebruiker toevoegen**), zodat niemand een gedeeld account gebruikt.
3. **Authentik voorbereiden.** Maak in Authentik een OAuth2/OpenID-provider en een applicatie voor ClusterForge, met de redirect URI die **Instellingen → Inloggen via Authentik** toont, en twee groepen (bijvoorbeeld `cf-admins` en `cf-viewers`).
4. **Instellen en testen.** Vul issuer, client-ID en -geheim en de twee groepen in. Laat **Nieuwe gebruikers meteen een account geven** uit tot iedereen gekoppeld is. Kies **Test** naast de issuer: ClusterForge haalt de configuratie van Authentik op.
5. **Koppelen.** Elke gebruiker meldt lokaal aan en kiest **Instellingen → Authentik koppelen**. Accounts toont wie al gekoppeld is.
6. **Proberen.** Meld af en kies op de loginpagina de knop van Authentik. Kijk in het logboek (Aanmelden en accounts) of de login via Authentik binnenkwam.
7. **Terugweg nakijken.** Zet Authentik even uit (of kies een foute issuer en zet hem daarna terug): de loginpagina opent meteen de lokale login, en **Wat moet ik doen** meldt dat Authentik niet antwoordt.

Terug naar alleen lokaal: zet **Inloggen via Authentik** uit. Niemand verliest zijn account; de koppelingen blijven bewaard voor later.

## Gevoelige acties met Authentik

Wie via Authentik aanmeldde, bevestigt een gevoelige wijziging die meer dan vijf minuten na het aanmelden komt opnieuw via Authentik, of met het lokale wachtwoord of de lokale code.

## Opvolgen

- Prometheus: `clusterforge_logins_24h{outcome}` en `clusterforge_accounts{kind}` (`without_2fa`, `admin_without_2fa`, `authentik_linked`, `break_glass`, `break_glass_untested`, `stale`), `clusterforge_oidc{kind}` (`enabled`, `reachable`), met de alarmen **ClusterForgeBeheerderZonder2FA**, **ClusterForgeAuthentikOnbereikbaar**, **ClusterForgeGeenBreakGlass** en **ClusterForgeBreakGlassNietGetest** ([prometheus.md](prometheus.md)).
- Power BI en Excel: de tabellen `users`, `logins_daily` en `account_events` ([powerbi.md](powerbi.md)).
- Het logboek (**Logboek → Aanmelden en accounts**): `user.created`, `user.role_changed`, `user.reset`, `user.disabled`, `user.enabled`, `user.break_glass_changed`, `auth.break_glass_login`, `user.oidc_linked`, `user.oidc_unlinked`, `auth.login` en `auth.login_failed`.
