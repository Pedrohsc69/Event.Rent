BEGIN;

-- The API authorizes both operational roles. Keep matching the stock movement and its author.
CREATE OR REPLACE FUNCTION validar_regularizacao_operacional() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origem ocorrencias%ROWTYPE; destino ocorrencias%ROWTYPE; manutencao manutencoes%ROWTYPE; equipamento uuid;
BEGIN
  IF NEW.ocorrencia_id IS NOT NULL THEN
    SELECT * INTO origem FROM ocorrencias WHERE (empresa_id,id)=(NEW.empresa_id,NEW.ocorrencia_id)
      AND confirmado_em <= NEW.data_regularizacao AND status NOT IN ('RESOLVIDA','DESCARTADA');
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-incident-invalid'; END IF;
    equipamento := origem.equipamento_id;
  END IF;
  IF NEW.manutencao_id IS NOT NULL THEN
    SELECT * INTO manutencao FROM manutencoes WHERE (empresa_id,id)=(NEW.empresa_id,NEW.manutencao_id)
      AND status = 'CONCLUIDA' AND data_conclusao <= NEW.data_regularizacao;
    IF NOT FOUND OR manutencao.ocorrencia_id IS DISTINCT FROM NEW.ocorrencia_id
      OR (NEW.tipo = 'REPARO' AND (manutencao.quantidade_recuperada,manutencao.data_liberacao) IS DISTINCT FROM (NEW.quantidade,NEW.data_regularizacao))
      OR (NEW.tipo = 'BAIXA_DEFINITIVA' AND manutencao.quantidade_irrecuperavel < NEW.quantidade) THEN
      RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-maintenance-invalid';
    END IF;
    equipamento := manutencao.equipamento_id;
  ELSIF origem.tipo IS DISTINCT FROM 'PERDA'::tipo_ocorrencia THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-loss-required';
  END IF;
  IF NEW.tipo = 'TRANSFERENCIA_AVARIA' THEN
    SELECT * INTO destino FROM ocorrencias o WHERE (o.empresa_id,o.id)=(NEW.empresa_id,NEW.ocorrencia_destino_id)
      AND o.origem = 'RECUPERACAO_COM_AVARIA' AND o.tipo = 'AVARIA';
    IF NOT FOUND OR (destino.reserva_id,destino.equipamento_id,destino.quantidade_afetada,destino.confirmado_em)
      IS DISTINCT FROM (origem.reserva_id,origem.equipamento_id,NEW.quantidade,NEW.data_regularizacao) THEN
      RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-transfer-invalid';
    END IF;
  ELSIF NEW.tipo = 'BAIXA_DEFINITIVA' AND NOT EXISTS (
    SELECT 1 FROM movimentacoes_estoque m JOIN usuarios u ON (m.empresa_id,m.registrado_por_id)=(u.empresa_id,u.id)
    WHERE (m.empresa_id,m.id)=(NEW.empresa_id,NEW.movimentacao_estoque_id) AND m.tipo='BAIXA'
      AND (m.equipamento_id,m.quantidade,m.registrado_por_id,m.criado_em)=(equipamento,NEW.quantidade,NEW.registrado_por_id,NEW.data_regularizacao)
      AND m.ocorrencia_id IS NOT DISTINCT FROM NEW.ocorrencia_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-stock-movement-invalid';
  END IF;
  RETURN NEW;
END $$;

COMMIT;
