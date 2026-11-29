package auth

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/store"
)

// CreateOIDCUser maakt een account voor iemand die zich voor het eerst via
// Authentik aanmeldt. Het lokale wachtwoord is willekeurig en onbekend:
// lokaal inloggen kan pas na `clusterforge-server user reset`.
func (s *Service) CreateOIDCUser(ctx context.Context, username string, role store.UserRole, issuer, subject string) (store.User, error) {
	if !usernameRe.MatchString(username) {
		return store.User{}, ValidationError{"gebruikersnaam uit Authentik past niet: 2 tot 64 tekens, letters, cijfers, punt, streepje of underscore"}
	}
	pw, err := newToken()
	if err != nil {
		return store.User{}, err
	}
	hash, err := HashPassword(ctx, pw)
	if err != nil {
		return store.User{}, err
	}
	user, err := s.q.CreateOIDCUser(ctx, store.CreateOIDCUserParams{
		Username: username, PasswordHash: hash, Role: role, OidcIssuer: &issuer, OidcSubject: &subject,
	})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return store.User{}, ErrUsernameTaken
	}
	if err != nil {
		return store.User{}, err
	}
	_ = s.ev.Write(ctx, nil, events.Event{
		Actor: events.System(), SubjectType: "user", SubjectID: user.ID.String(),
		Action:  "user.created",
		Payload: map[string]any{"username": user.Username, "role": string(user.Role), "via": "authentik"},
	})
	return user, nil
}
