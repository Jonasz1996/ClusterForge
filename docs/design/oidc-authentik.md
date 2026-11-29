# Inloggen via Authentik (OIDC)

Gevraagd 29/11. Naast de lokale login (wachtwoord + TOTP) een knop
"Inloggen met Authentik". De lokale login blijft altijd de noodweg.

## Werking

- Authorization code flow met PKCE (S256), state en nonce. De state staat in
  `oidc_login_states` (werkt ook met ClusterForge zelf in HA) en is gebonden
  aan de browser met cookie `cf_oidc` (SameSite=Lax, 10 min, één keer).
- ID-token gecontroleerd met de JWKS van Authentik (RS256/ES256) of met het
  clientgeheim (HS256). Geen externe bibliotheek: `internal/oidc`.
- Account: eerst op `(oidc_issuer, oidc_subject)`, anders op gebruikersnaam
  (instelbaar), anders een nieuw account (instelbaar, wachtwoord willekeurig).
- Rol uit de Authentik-groepen (beheerders / kijkers). Wie in geen van
  beide zit, komt niet binnen. De laatste actieve beheerder wordt nooit
  teruggezet naar kijker.

## Tweestapsverificatie

- Een sessie onthoudt hoe ze ontstond (`sessions.auth_method`) en of ze als
  tweestapsverificatie telt (`sessions.mfa`): Authentik meldt `mfa` in `amr`,
  of de beheerder zet "Authentik dwingt MFA af" aan.
- Prod-2FA (migratie 00140) kijkt voor een Authentik-sessie naar die MFA in
  plaats van naar de eigen TOTP.
- Gevoelige wijzigingen (die nu wachtwoord of code vragen): een
  Authentik-sessie die jonger is dan 5 minuten mag meteen; anders antwoordt
  de server `403 oidc_reauth_required`. De webinterface toont dan "Bevestig
  via Authentik", opent een venster met `prompt=login&max_age=0`, en stuurt
  dezelfde request daarna opnieuw. `auth_time` moet na de vraag liggen en het
  moet dezelfde Authentik-gebruiker zijn.
- Wie het lokale wachtwoord of de lokale code toch invult, kan dat nog.

## Authentik instellen

Provider OAuth2/OpenID: redirect URI (strict) zoals Instellingen → Inloggen
via Authentik toont (`…/api/v1/auth/oidc/callback`), scopes openid, profile,
email, signing key kiezen. Confidential (geheim, vraagt CF_MASTER_KEY) of
Public (PKCE).
