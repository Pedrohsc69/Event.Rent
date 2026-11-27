BEGIN;

-- Keep row immutability immediate. The inter-table relationship is checked
-- against the final transaction state by the constraint triggers below.
CREATE OR REPLACE FUNCTION validar_origem_ocorrencia() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (OLD.id, OLD.empresa_id, OLD.reserva_id, OLD.equipamento_id, OLD.kit_id, OLD.registrado_por_id, OLD.tipo,
        OLD.origem, OLD.descricao, OLD.quantidade_afetada, OLD.criado_em)
      IS DISTINCT FROM (NEW.id, NEW.empresa_id, NEW.reserva_id, NEW.equipamento_id, NEW.kit_id, NEW.registrado_por_id,
        NEW.tipo, NEW.origem, NEW.descricao, NEW.quantidade_afetada, NEW.criado_em)
      OR (OLD.confirmado_em IS NOT NULL AND (NEW.confirmado_em IS NULL OR OLD.item_devolucao_id IS DISTINCT FROM NEW.item_devolucao_id))
      OR (OLD.status IN ('DESCARTADA','RESOLVIDA') AND
        (OLD.status, OLD.resolvido_por_id, OLD.resolvido_em, OLD.justificativa_descarte) IS DISTINCT FROM
        (NEW.status, NEW.resolvido_por_id, NEW.resolvido_em, NEW.justificativa_descarte)) THEN
      RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'incident-history-immutable';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION verificar_vistoria_ocorrencias(empresa uuid, reserva uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE devolucao devolucoes%ROWTYPE;
BEGIN
  -- A temporal incident write and a return date write must serialize even
  -- when a SQL client bypasses the API's reservation lock.
  SELECT * INTO devolucao FROM devolucoes d
    WHERE (d.empresa_id, d.reserva_id) = (empresa, reserva) FOR SHARE;

  IF EXISTS (
    SELECT 1 FROM ocorrencias o
    LEFT JOIN itens_devolucao i ON (i.empresa_id,i.id)=(o.empresa_id,o.item_devolucao_id)
    JOIN reservas r ON (r.empresa_id,r.id)=(o.empresa_id,o.reserva_id)
    WHERE (o.empresa_id,o.reserva_id)=(empresa,reserva)
      AND o.confirmado_em IS NOT NULL AND o.origem <> 'RECUPERACAO_COM_AVARIA'
      AND (devolucao.id IS NULL OR o.confirmado_em IS DISTINCT FROM devolucao.data_devolucao
        OR (o.tipo='ATRASO' AND devolucao.data_devolucao <= r.data_fim)
        OR (o.tipo IN ('AVARIA','PERDA') AND
          (i.id IS NULL OR i.devolucao_id IS DISTINCT FROM devolucao.id
            OR i.equipamento_id IS DISTINCT FROM o.equipamento_id
            OR o.quantidade_afetada IS DISTINCT FROM
              CASE o.tipo WHEN 'AVARIA' THEN i.quantidade_avariada ELSE i.quantidade_perdida END)))
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='incident-return-final-state-mismatch',
      DETAIL=format('Reserva %s da empresa %s', reserva, empresa);
  END IF;
END $$;

CREATE FUNCTION validar_vistoria_diferida() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM verificar_vistoria_ocorrencias(OLD.empresa_id, OLD.reserva_id);
  ELSE
    PERFORM verificar_vistoria_ocorrencias(NEW.empresa_id, NEW.reserva_id);
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER devolucoes_vistoria_consistente
  AFTER INSERT OR UPDATE OF data_devolucao OR DELETE ON devolucoes
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION validar_vistoria_diferida();

CREATE CONSTRAINT TRIGGER ocorrencias_vistoria_consistente
  AFTER INSERT OR UPDATE OF confirmado_em, item_devolucao_id ON ocorrencias
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NEW.confirmado_em IS NOT NULL AND NEW.origem <> 'RECUPERACAO_COM_AVARIA')
  EXECUTE FUNCTION validar_vistoria_diferida();

CREATE FUNCTION anotacoes_ocorrencia_validas(anotacoes jsonb) RETURNS boolean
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
      OR NOT (item ? 'text' OR item ? 'estimatedCostCents') THEN RETURN false; END IF;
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

CREATE FUNCTION proteger_anotacoes_ocorrencia() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE anteriores integer := 0; item jsonb;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.anotacoes = OLD.anotacoes THEN RETURN NEW; END IF;
    anteriores := jsonb_array_length(OLD.anotacoes);
    IF jsonb_typeof(NEW.anotacoes) IS DISTINCT FROM 'array'
      OR jsonb_array_length(NEW.anotacoes) < anteriores
      OR EXISTS (SELECT 1 FROM generate_series(0, anteriores-1) indice
        WHERE OLD.anotacoes->indice IS DISTINCT FROM NEW.anotacoes->indice)
    THEN RAISE EXCEPTION USING ERRCODE='23001', MESSAGE='incident-annotations-append-only'; END IF;
  END IF;
  IF NOT anotacoes_ocorrencia_validas(NEW.anotacoes) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='incident-annotations-invalid';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(NEW.anotacoes) WITH ORDINALITY AS note(value, pos)
    WHERE pos > anteriores
  LOOP
    PERFORM 1 FROM usuarios u WHERE (u.empresa_id,u.id)=(NEW.empresa_id,(item->>'registeredById')::uuid)
      FOR KEY SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='incident-annotation-author-invalid';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

-- Audit existing data without guessing or rewriting historical records.
DO $$
DECLARE registro record; invalidas text;
BEGIN
  FOR registro IN SELECT DISTINCT empresa_id,reserva_id FROM ocorrencias
    WHERE confirmado_em IS NOT NULL AND origem <> 'RECUPERACAO_COM_AVARIA'
  LOOP PERFORM verificar_vistoria_ocorrencias(registro.empresa_id, registro.reserva_id); END LOOP;

  SELECT string_agg(id::text, ', ' ORDER BY id) INTO invalidas FROM ocorrencias
    WHERE NOT anotacoes_ocorrencia_validas(anotacoes);
  IF invalidas IS NOT NULL THEN
    RAISE EXCEPTION 'Anotações legadas com formato inválido: %', invalidas;
  END IF;
  SELECT string_agg(DISTINCT o.id::text, ', ' ORDER BY o.id::text) INTO invalidas
    FROM ocorrencias o CROSS JOIN LATERAL jsonb_array_elements(o.anotacoes) item
    WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE (u.empresa_id,u.id)=(o.empresa_id,(item->>'registeredById')::uuid));
  IF invalidas IS NOT NULL THEN
    RAISE EXCEPTION 'Anotações legadas com autoria incompatível: %', invalidas;
  END IF;
END $$;

ALTER TABLE ocorrencias ADD CONSTRAINT ocorrencias_anotacoes_estrutura_check
  CHECK (anotacoes_ocorrencia_validas(anotacoes));

CREATE TRIGGER ocorrencias_anotacoes_incrementais
  BEFORE INSERT OR UPDATE OF anotacoes ON ocorrencias FOR EACH ROW
  EXECUTE FUNCTION proteger_anotacoes_ocorrencia();

-- The default is an internal marker, never an effective timestamp on disk.
-- API code and audited historical imports can provide an explicit instant.
ALTER TABLE movimentacoes_estoque ALTER COLUMN criado_em
  SET DEFAULT 'infinity'::timestamp with time zone;

CREATE FUNCTION atribuir_instante_movimentacao_estoque() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.criado_em IS NULL OR NEW.criado_em = 'infinity'::timestamptz THEN
    PERFORM 1 FROM equipamentos e
      WHERE (e.empresa_id,e.id)=(NEW.empresa_id,NEW.equipamento_id) FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='stock-movement-equipment-not-found';
    END IF;
    NEW.criado_em := clock_timestamp()::timestamptz(3);
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER movimentacoes_estoque_instante_efetivo
  BEFORE INSERT ON movimentacoes_estoque FOR EACH ROW
  EXECUTE FUNCTION atribuir_instante_movimentacao_estoque();

ALTER TABLE movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_instante_finito_check
  CHECK (isfinite(criado_em));

COMMIT;
