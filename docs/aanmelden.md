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

## Accounts beheren (beheerder)

**Instellingen → Accounts** toont per account de rol, of 2FA aan staat en of het aan Authentik gekoppeld is. **Ontkoppelen…** maakt de koppeling van een ander account los, met je eigen wachtwoord en een bevestiging. Het lokale wachtwoord en de 2FA van dat account blijven; zijn sessies worden afgemeld. Opnieuw koppelen doet de gebruiker zelf.

## Gevoelige acties met Authentik

Wie via Authentik aanmeldde, bevestigt een gevoelige wijziging die meer dan vijf minuten na het aanmelden komt opnieuw via Authentik, of met het lokale wachtwoord of de lokale code.

## Opvolgen

- Prometheus: `clusterforge_logins_24h{outcome}` en `clusterforge_accounts{kind}` (`without_2fa`, `admin_without_2fa`, `authentik_linked`), met het alarm **ClusterForgeBeheerderZonder2FA** ([prometheus.md](prometheus.md)).
- Power BI en Excel: de tabellen `users` en `logins_daily` ([powerbi.md](powerbi.md)).
- Het logboek: `user.oidc_linked`, `user.oidc_unlinked`, `auth.login` en `auth.login_failed`.
