package aiops

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/Jonasz1996/clusterforge/internal/events"
)

// Standaarden: de Ollama van AI-verslag op LokaleAI-1 (CT 151) met het
// model en de contextgrootte die AI-verslag gebruikt (LLM_CTX 12288; een
// andere num_ctx laat Ollama het model opnieuw laden).
const (
	DefaultURL     = "http://192.168.10.151:11434"
	DefaultModel   = "qwen3.5:9b"
	DefaultNumCtx  = 12288
	DefaultTimeout = 300
	DefaultMaxWait = 120
)

// Settings zijn de instellingen van de plugin.
type Settings struct {
	OllamaURL string
	Model     string
	NumCtx    int
	Windows   string
	// RequestTimeout is hoe lang één antwoord van het model mag duren.
	RequestTimeout time.Duration
	// MaxWait is hoe lang een vraag of scan in de wachtrij mag staan.
	MaxWait       time.Duration
	ReleaseAtEnd  bool
	AllowCommands bool
	ViewerAccess  bool
	UpdatedAt     *time.Time
	UpdatedBy     *uuid.UUID
}

// Defaults zijn de instellingen zolang niemand ze opslaat.
func Defaults() Settings {
	return Settings{
		OllamaURL: DefaultURL, Model: DefaultModel, NumCtx: DefaultNumCtx, Windows: DefaultWindows,
		RequestTimeout: DefaultTimeout * time.Second, MaxWait: DefaultMaxWait * time.Minute, ReleaseAtEnd: true,
	}
}

// ParsedWindows geeft de vensters; een ongeldige waarde (kan niet via
// Save) telt als de standaard.
func (s Settings) ParsedWindows() Windows {
	ws, err := ParseWindows(s.Windows)
	if err != nil {
		ws, _ = ParseWindows(DefaultWindows)
	}
	return ws
}

// ValidationError is foute invoer, met het veld.
type ValidationError struct{ Field, Msg string }

func (e ValidationError) Error() string { return e.Msg }

var modelRe = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$`)

// Validate controleert en normaliseert de instellingen.
func (s *Settings) Validate() error {
	u, err := ValidURL(s.OllamaURL)
	if err != nil {
		return ValidationError{"ollama_url", err.Error()}
	}
	s.OllamaURL = u
	s.Model = strings.TrimSpace(s.Model)
	if !modelRe.MatchString(s.Model) {
		return ValidationError{"model", "de naam van het model is zoals qwen3.5:9b"}
	}
	if s.NumCtx < 2048 || s.NumCtx > 262144 {
		return ValidationError{"num_ctx", "de contextgrootte ligt tussen 2048 en 262144"}
	}
	ws, err := ParseWindows(s.Windows)
	if err != nil {
		return ValidationError{"windows", err.Error()}
	}
	s.Windows = ws.String()
	if s.RequestTimeout < 10*time.Second || s.RequestTimeout > time.Hour {
		return ValidationError{"request_timeout_seconds", "de time-out per antwoord ligt tussen 10 en 3600 seconden"}
	}
	if s.MaxWait < time.Minute || s.MaxWait > 24*time.Hour {
		return ValidationError{"max_wait_minutes", "de wachttijd in de wachtrij ligt tussen 1 en 1440 minuten"}
	}
	return nil
}

// Settings leest de instellingen, of de standaard zolang er geen zijn.
func (s *Service) Settings(ctx context.Context) (Settings, error) {
	st := Defaults()
	var timeout, wait int
	err := s.pool.QueryRow(ctx, `SELECT ollama_url, model, num_ctx, windows, request_timeout_s, max_wait_min, release_at_end,
		allow_commands, viewer_access, updated_at, updated_by FROM ai_settings WHERE id`).Scan(
		&st.OllamaURL, &st.Model, &st.NumCtx, &st.Windows, &timeout, &wait, &st.ReleaseAtEnd, &st.AllowCommands, &st.ViewerAccess,
		&st.UpdatedAt, &st.UpdatedBy)
	if errors.Is(err, pgx.ErrNoRows) {
		return Defaults(), nil
	}
	if err != nil {
		return Settings{}, err
	}
	st.RequestTimeout, st.MaxWait = time.Duration(timeout)*time.Second, time.Duration(wait)*time.Minute
	return st, nil
}

// SaveSettings bewaart de instellingen; het logboek krijgt wat veranderde.
func (s *Service) SaveSettings(ctx context.Context, actor events.Actor, by *uuid.UUID, in Settings) (Settings, error) {
	if err := in.Validate(); err != nil {
		return Settings{}, err
	}
	cur, err := s.Settings(ctx)
	if err != nil {
		return Settings{}, err
	}
	_, err = s.pool.Exec(ctx, `INSERT INTO ai_settings (id, ollama_url, model, num_ctx, windows, request_timeout_s, max_wait_min,
		release_at_end, allow_commands, viewer_access, updated_at, updated_by)
		VALUES (true, $1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $10)
		ON CONFLICT (id) DO UPDATE SET ollama_url = $1, model = $2, num_ctx = $3, windows = $4, request_timeout_s = $5,
		max_wait_min = $6, release_at_end = $7, allow_commands = $8, viewer_access = $9, updated_at = now(), updated_by = $10`,
		in.OllamaURL, in.Model, in.NumCtx, in.Windows, int(in.RequestTimeout/time.Second), int(in.MaxWait/time.Minute),
		in.ReleaseAtEnd, in.AllowCommands, in.ViewerAccess, by)
	if err != nil {
		return Settings{}, err
	}
	diff := map[string]any{}
	change := func(field string, from, to any) {
		if from != to {
			diff[field] = map[string]any{"from": from, "to": to}
		}
	}
	change("ollama_url", cur.OllamaURL, in.OllamaURL)
	change("model", cur.Model, in.Model)
	change("num_ctx", cur.NumCtx, in.NumCtx)
	change("windows", cur.Windows, in.Windows)
	change("request_timeout_seconds", int(cur.RequestTimeout/time.Second), int(in.RequestTimeout/time.Second))
	change("max_wait_minutes", int(cur.MaxWait/time.Minute), int(in.MaxWait/time.Minute))
	change("release_at_end", cur.ReleaseAtEnd, in.ReleaseAtEnd)
	change("allow_commands", cur.AllowCommands, in.AllowCommands)
	change("viewer_access", cur.ViewerAccess, in.ViewerAccess)
	if len(diff) > 0 {
		_ = s.ev.Write(ctx, nil, events.Event{Actor: actor, SubjectType: "ai", SubjectID: "settings", Action: "ai.settings_updated", Payload: diff})
	}
	s.Kick()
	return s.Settings(ctx)
}

// describeWait is de zin bij een vraag die op een venster wacht. Alleen de
// minuut: de server draait in UTC, wie leest niet.
func describeWait(ws Windows, now time.Time) string {
	next := ws.Next(now)
	return fmt.Sprintf("wacht op het GPU-venster (%s); het volgende opent om :%02d", ws.Label(), next.Minute())
}
