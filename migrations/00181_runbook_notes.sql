-- +goose Up
-- Eigen notities in het draaiboek van een cluster: per hoofdstuk van het
-- draaiboek één stuk tekst dat een beheerder zelf schrijft (wat de template
-- niet weet: een eigenaardigheid, wie je belt, een omweg). Ze staan onder
-- dat hoofdstuk in het draaiboek en gaan mee naar GitHub.
CREATE TABLE runbook_notes (
    cluster_id uuid NOT NULL REFERENCES clusters (id) ON DELETE CASCADE,
    section    text NOT NULL CHECK (section IN ('about', 'restart', 'failover', 'backup', 'commands', 'alarms')),
    text       text NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
    updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (cluster_id, section)
);

-- +goose Down
DROP TABLE runbook_notes;
