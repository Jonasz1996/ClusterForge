-- +goose Up
-- Vangnet voor volle schijven: boven cleanup_pct ruimt de agent meteen op
-- (ook als het automatische onderhoud uit staat), boven alarm_pct komt er
-- een melding met de grootste groeier, hoogstens om de alarm_hours uur.
CREATE TABLE upkeep_safety (
    id          boolean PRIMARY KEY DEFAULT true CHECK (id),
    enabled     boolean NOT NULL DEFAULT true,
    cleanup_pct integer NOT NULL DEFAULT 85,
    alarm_pct   integer NOT NULL DEFAULT 90,
    alarm_hours integer NOT NULL DEFAULT 6,
    updated_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO upkeep_safety (id) VALUES (true);

-- +goose Down
DROP TABLE upkeep_safety;
