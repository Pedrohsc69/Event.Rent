BEGIN;

-- Prevent appends between the preflight and activation of the revised validator.
LOCK TABLE ocorrencias IN SHARE ROW EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION anotacoes_ocorrencia_validas(anotacoes jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE item jsonb; valor numeric; instante text;
BEGIN
  IF jsonb_typeof(anotacoes) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(anotacoes) LOOP
    IF jsonb_typeof(item) <> 'object' THEN RETURN false; END IF;
    IF NOT (item ? 'registeredById' AND item ? 'createdAt')
      OR item - ARRAY['registeredById','createdAt','text','estimatedCostCents'] <> '{}'::jsonb
      OR jsonb_typeof(item->'registeredById') <> 'string'
      OR item->>'registeredById' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR NOT pg_input_is_valid(item->>'registeredById','uuid')
      OR jsonb_typeof(item->'createdAt') <> 'string'
      OR NOT (item ? 'text' OR coalesce(item->'estimatedCostCents' <> 'null'::jsonb, false)) THEN RETURN false; END IF;
    instante := item->>'createdAt';
    IF instante !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]\.[0-9]{3}Z$'
      OR NOT pg_input_is_valid(instante,'timestamptz') THEN RETURN false; END IF;
    IF item ? 'text' AND (jsonb_typeof(item->'text') <> 'string'
      OR item->>'text' !~ '[^[:space:]]' OR length(item->>'text') > 6000) THEN RETURN false; END IF;
    IF item ? 'estimatedCostCents' AND item->'estimatedCostCents' <> 'null'::jsonb THEN
      IF jsonb_typeof(item->'estimatedCostCents') <> 'number' THEN RETURN false; END IF;
      valor := (item->>'estimatedCostCents')::numeric;
      IF valor < 0 OR valor > 999999999999 OR trunc(valor) <> valor THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
END $$;

-- PostgreSQL does not recheck existing rows when a CHECK's function is replaced.
DO $$
DECLARE invalidas text;
BEGIN
  SELECT string_agg(id::text, ', ' ORDER BY id) INTO invalidas
    FROM ocorrencias WHERE NOT anotacoes_ocorrencia_validas(anotacoes);
  IF invalidas IS NOT NULL THEN
    RAISE EXCEPTION 'Anotações sem conteúdo válido nas ocorrências: %', invalidas;
  END IF;
END $$;

COMMIT;
