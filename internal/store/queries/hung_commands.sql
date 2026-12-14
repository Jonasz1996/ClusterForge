-- name: ListHungCommandFacts :many
-- Actieve nodes waarvan de agent hangende statuscommando's meldt (een
-- proces in D-state, bv. iscsiadm), uit de facts van het laatste uur.
SELECT n.id, n.hostname, (f.facts -> 'hung_commands')::jsonb AS hung_commands
FROM nodes n
JOIN node_facts f ON f.node_id = n.id
WHERE n.lifecycle = 'active'
  AND f.collected_at > now() - interval '1 hour'
  AND jsonb_typeof(f.facts -> 'hung_commands') = 'array'
  AND jsonb_array_length(f.facts -> 'hung_commands') > 0
ORDER BY n.hostname;
