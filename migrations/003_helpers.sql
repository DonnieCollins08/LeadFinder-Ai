create or replace function jsonb_object_length_safe(j jsonb) returns integer
language sql immutable as $$ select count(*)::int from jsonb_object_keys(coalesce(j, '{}'::jsonb)) $$;
