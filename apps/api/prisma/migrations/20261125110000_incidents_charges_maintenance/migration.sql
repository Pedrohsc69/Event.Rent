BEGIN;

-- CreateEnum
CREATE TYPE "tipo_ocorrencia" AS ENUM ('ATRASO', 'AVARIA', 'PERDA');

-- CreateEnum
CREATE TYPE "status_ocorrencia" AS ENUM ('PENDENTE', 'EM_TRATAMENTO', 'RESOLVIDA', 'DESCARTADA');

-- CreateEnum
CREATE TYPE "origem_ocorrencia" AS ENUM ('PRELIMINAR', 'VISTORIA', 'RECUPERACAO_COM_AVARIA');

-- CreateEnum
CREATE TYPE "status_cobranca" AS ENUM ('ATIVA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_manutencao" AS ENUM ('EM_ANDAMENTO', 'CONCLUIDA');

-- CreateEnum
CREATE TYPE "tipo_regularizacao" AS ENUM ('RECUPERACAO', 'REPARO', 'BAIXA_DEFINITIVA', 'TRANSFERENCIA_AVARIA');

-- AlterTable
ALTER TABLE "movimentacoes_estoque" ADD COLUMN     "ocorrencia_id" UUID;

-- CreateTable
CREATE TABLE "ocorrencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "item_devolucao_id" UUID,
    "equipamento_id" UUID,
    "kit_id" UUID,
    "registrado_por_id" UUID NOT NULL,
    "tipo" "tipo_ocorrencia" NOT NULL,
    "origem" "origem_ocorrencia" NOT NULL,
    "status" "status_ocorrencia" NOT NULL,
    "descricao" TEXT NOT NULL,
    "quantidade_afetada" INTEGER,
    "valor_estimado_manutencao" DECIMAL(12,2),
    "confirmado_em" TIMESTAMPTZ(3),
    "resolvido_em" TIMESTAMPTZ(3),
    "resolvido_por_id" UUID,
    "justificativa_descarte" TEXT,
    "anotacoes" JSONB NOT NULL DEFAULT '[]',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ocorrencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cobrancas_adicionais" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "ocorrencia_id" UUID NOT NULL,
    "registrado_por_id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "status" "status_cobranca" NOT NULL,
    "cancelado_por_id" UUID,
    "cancelado_em" TIMESTAMPTZ(3),
    "motivo_cancelamento" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobrancas_adicionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manutencoes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "ocorrencia_id" UUID,
    "registrado_por_id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "status" "status_manutencao" NOT NULL,
    "data_inicio" TIMESTAMPTZ(3) NOT NULL,
    "data_conclusao" TIMESTAMPTZ(3),
    "quantidade_recuperada" INTEGER,
    "quantidade_irrecuperavel" INTEGER,
    "custo_efetivo" DECIMAL(12,2),
    "concluido_por_id" UUID,
    "data_liberacao" TIMESTAMPTZ(3),
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manutencoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regularizacoes_ocorrencia" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "ocorrencia_id" UUID,
    "manutencao_id" UUID,
    "ocorrencia_destino_id" UUID,
    "movimentacao_estoque_id" UUID,
    "registrado_por_id" UUID NOT NULL,
    "tipo" "tipo_regularizacao" NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "justificativa" TEXT NOT NULL,
    "data_regularizacao" TIMESTAMPTZ(3) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "regularizacoes_ocorrencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ocorrencias_empresa_id_status_criado_em_idx" ON "ocorrencias"("empresa_id", "status", "criado_em");

-- CreateIndex
CREATE INDEX "ocorrencias_empresa_id_tipo_confirmado_em_idx" ON "ocorrencias"("empresa_id", "tipo", "confirmado_em");

-- CreateIndex
CREATE INDEX "ocorrencias_empresa_id_reserva_id_idx" ON "ocorrencias"("empresa_id", "reserva_id");

-- CreateIndex
CREATE INDEX "ocorrencias_empresa_id_equipamento_id_confirmado_em_idx" ON "ocorrencias"("empresa_id", "equipamento_id", "confirmado_em");

-- CreateIndex
CREATE INDEX "ocorrencias_empresa_id_item_devolucao_id_idx" ON "ocorrencias"("empresa_id", "item_devolucao_id");

-- CreateIndex
CREATE UNIQUE INDEX "ocorrencias_empresa_id_id_key" ON "ocorrencias"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "cobrancas_adicionais_empresa_id_status_criado_em_idx" ON "cobrancas_adicionais"("empresa_id", "status", "criado_em");

-- CreateIndex
CREATE INDEX "cobrancas_adicionais_empresa_id_ocorrencia_id_idx" ON "cobrancas_adicionais"("empresa_id", "ocorrencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "cobrancas_adicionais_empresa_id_id_key" ON "cobrancas_adicionais"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "manutencoes_empresa_id_status_data_inicio_idx" ON "manutencoes"("empresa_id", "status", "data_inicio");

-- CreateIndex
CREATE INDEX "manutencoes_empresa_id_equipamento_id_data_inicio_idx" ON "manutencoes"("empresa_id", "equipamento_id", "data_inicio");

-- CreateIndex
CREATE INDEX "manutencoes_empresa_id_ocorrencia_id_idx" ON "manutencoes"("empresa_id", "ocorrencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "manutencoes_empresa_id_id_key" ON "manutencoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "regularizacoes_movimentacao_key" ON "regularizacoes_ocorrencia"("movimentacao_estoque_id");

-- CreateIndex
CREATE INDEX "regularizacoes_ocorrencia_empresa_id_ocorrencia_id_data_reg_idx" ON "regularizacoes_ocorrencia"("empresa_id", "ocorrencia_id", "data_regularizacao");

-- CreateIndex
CREATE INDEX "regularizacoes_ocorrencia_empresa_id_manutencao_id_data_reg_idx" ON "regularizacoes_ocorrencia"("empresa_id", "manutencao_id", "data_regularizacao");

-- CreateIndex
CREATE UNIQUE INDEX "regularizacoes_destino_empresa_key" ON "regularizacoes_ocorrencia"("empresa_id", "ocorrencia_destino_id");

-- CreateIndex
CREATE UNIQUE INDEX "regularizacoes_movimentacao_empresa_key" ON "regularizacoes_ocorrencia"("empresa_id", "movimentacao_estoque_id");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_empresa_id_ocorrencia_id_idx" ON "movimentacoes_estoque"("empresa_id", "ocorrencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "movimentacoes_estoque_empresa_id_id_key" ON "movimentacoes_estoque"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_devolucao_empresa_id_id_key" ON "itens_devolucao"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_empresa_id_ocorrencia_id_fkey" FOREIGN KEY ("empresa_id", "ocorrencia_id") REFERENCES "ocorrencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_reserva_id_fkey" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_item_devolucao_id_fkey" FOREIGN KEY ("empresa_id", "item_devolucao_id") REFERENCES "itens_devolucao"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_kit_id_fkey" FOREIGN KEY ("empresa_id", "kit_id") REFERENCES "kits"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_empresa_id_resolvido_por_id_fkey" FOREIGN KEY ("empresa_id", "resolvido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cobrancas_adicionais" ADD CONSTRAINT "cobrancas_adicionais_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cobrancas_adicionais" ADD CONSTRAINT "cobrancas_adicionais_empresa_id_ocorrencia_id_fkey" FOREIGN KEY ("empresa_id", "ocorrencia_id") REFERENCES "ocorrencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cobrancas_adicionais" ADD CONSTRAINT "cobrancas_adicionais_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cobrancas_adicionais" ADD CONSTRAINT "cobrancas_adicionais_empresa_id_cancelado_por_id_fkey" FOREIGN KEY ("empresa_id", "cancelado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_empresa_id_ocorrencia_id_fkey" FOREIGN KEY ("empresa_id", "ocorrencia_id") REFERENCES "ocorrencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manutencoes" ADD CONSTRAINT "manutencoes_empresa_id_concluido_por_id_fkey" FOREIGN KEY ("empresa_id", "concluido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_ocorrencia_id_fkey" FOREIGN KEY ("empresa_id", "ocorrencia_id") REFERENCES "ocorrencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_manutencao_id_fkey" FOREIGN KEY ("empresa_id", "manutencao_id") REFERENCES "manutencoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_ocorrencia_destino_id_fkey" FOREIGN KEY ("empresa_id", "ocorrencia_destino_id") REFERENCES "ocorrencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "regularizacoes_ocorrencia" ADD CONSTRAINT "regularizacoes_ocorrencia_empresa_id_movimentacao_estoque__fkey" FOREIGN KEY ("empresa_id", "movimentacao_estoque_id") REFERENCES "movimentacoes_estoque"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE ocorrencias
  ADD CONSTRAINT ocorrencias_descricao_check CHECK (descricao ~ '[^[:space:]]' AND jsonb_typeof(anotacoes) = 'array'),
  ADD CONSTRAINT ocorrencias_quantidade_check CHECK (
    (tipo = 'ATRASO' AND quantidade_afetada IS NULL AND equipamento_id IS NULL AND kit_id IS NULL AND item_devolucao_id IS NULL)
    OR (tipo <> 'ATRASO' AND quantidade_afetada IS NOT NULL AND quantidade_afetada > 0 AND equipamento_id IS NOT NULL)
  ),
  ADD CONSTRAINT ocorrencias_origem_check CHECK (
    (origem = 'PRELIMINAR' OR confirmado_em IS NOT NULL)
    AND (origem <> 'RECUPERACAO_COM_AVARIA' OR (tipo = 'AVARIA' AND item_devolucao_id IS NULL))
    AND (tipo = 'ATRASO' OR confirmado_em IS NULL OR origem = 'RECUPERACAO_COM_AVARIA' OR item_devolucao_id IS NOT NULL)
    AND (confirmado_em IS NOT NULL OR item_devolucao_id IS NULL)
  ),
  ADD CONSTRAINT ocorrencias_estado_check CHECK (
    (CASE WHEN status = 'RESOLVIDA' THEN resolvido_em IS NOT NULL AND resolvido_por_id IS NOT NULL AND confirmado_em IS NOT NULL AND resolvido_em >= confirmado_em
      ELSE resolvido_em IS NULL AND resolvido_por_id IS NULL END)
    AND (CASE WHEN status = 'DESCARTADA' THEN
      origem = 'PRELIMINAR' AND confirmado_em IS NULL AND justificativa_descarte IS NOT NULL AND justificativa_descarte ~ '[^[:space:]]'
      ELSE justificativa_descarte IS NULL END)
    AND (status <> 'EM_TRATAMENTO' OR confirmado_em IS NOT NULL)
  ),
  ADD CONSTRAINT ocorrencias_estimativa_check CHECK (valor_estimado_manutencao IS NULL OR
    (tipo = 'AVARIA' AND valor_estimado_manutencao >= 0 AND valor_estimado_manutencao < 'Infinity'::numeric));

CREATE UNIQUE INDEX ocorrencias_atraso_confirmado_key ON ocorrencias (empresa_id, reserva_id)
  WHERE tipo = 'ATRASO' AND confirmado_em IS NOT NULL;
CREATE UNIQUE INDEX ocorrencias_item_tipo_confirmado_key ON ocorrencias (empresa_id, item_devolucao_id, tipo)
  WHERE item_devolucao_id IS NOT NULL AND confirmado_em IS NOT NULL;

ALTER TABLE cobrancas_adicionais ADD CONSTRAINT cobrancas_validas_check CHECK (
  descricao ~ '[^[:space:]]' AND valor > 0 AND valor < 'Infinity'::numeric AND
  CASE WHEN status = 'ATIVA' THEN cancelado_em IS NULL AND cancelado_por_id IS NULL AND motivo_cancelamento IS NULL
    ELSE cancelado_em IS NOT NULL AND cancelado_em >= criado_em AND cancelado_por_id IS NOT NULL
      AND motivo_cancelamento IS NOT NULL AND motivo_cancelamento ~ '[^[:space:]]' END
);
ALTER TABLE manutencoes ADD CONSTRAINT manutencoes_resultado_check CHECK (
  quantidade > 0 AND descricao ~ '[^[:space:]]' AND
  CASE WHEN status = 'EM_ANDAMENTO' THEN
    data_conclusao IS NULL AND data_liberacao IS NULL AND quantidade_recuperada IS NULL
    AND quantidade_irrecuperavel IS NULL AND custo_efetivo IS NULL AND concluido_por_id IS NULL
  ELSE data_conclusao IS NOT NULL AND data_conclusao >= data_inicio AND concluido_por_id IS NOT NULL
    AND quantidade_recuperada IS NOT NULL AND quantidade_recuperada >= 0 AND quantidade_irrecuperavel IS NOT NULL
    AND quantidade_irrecuperavel >= 0 AND quantidade_recuperada::bigint + quantidade_irrecuperavel = quantidade
    AND custo_efetivo IS NOT NULL AND custo_efetivo >= 0 AND custo_efetivo < 'Infinity'::numeric
    AND (CASE WHEN quantidade_recuperada > 0 THEN data_liberacao IS NOT NULL AND data_liberacao = data_conclusao
      ELSE data_liberacao IS NULL END) END
);
ALTER TABLE regularizacoes_ocorrencia ADD CONSTRAINT regularizacoes_origem_check CHECK (
  quantidade > 0 AND justificativa ~ '[^[:space:]]' AND
  CASE tipo
    WHEN 'RECUPERACAO' THEN ocorrencia_id IS NOT NULL AND manutencao_id IS NULL
      AND ocorrencia_destino_id IS NULL AND movimentacao_estoque_id IS NULL
    WHEN 'REPARO' THEN manutencao_id IS NOT NULL AND ocorrencia_destino_id IS NULL AND movimentacao_estoque_id IS NULL
    WHEN 'BAIXA_DEFINITIVA' THEN (ocorrencia_id IS NOT NULL OR manutencao_id IS NOT NULL)
      AND ocorrencia_destino_id IS NULL AND movimentacao_estoque_id IS NOT NULL
    WHEN 'TRANSFERENCIA_AVARIA' THEN ocorrencia_id IS NOT NULL AND ocorrencia_destino_id IS NOT NULL
      AND ocorrencia_id <> ocorrencia_destino_id AND manutencao_id IS NULL AND movimentacao_estoque_id IS NULL
  END
);
CREATE UNIQUE INDEX regularizacoes_reparo_manutencao_key ON regularizacoes_ocorrencia (empresa_id, manutencao_id) WHERE tipo = 'REPARO';

CREATE FUNCTION validar_origem_ocorrencia() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF NEW.item_devolucao_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM itens_devolucao i JOIN devolucoes d ON (d.empresa_id,d.id)=(i.empresa_id,i.devolucao_id)
    WHERE (i.empresa_id,i.id)=(NEW.empresa_id,NEW.item_devolucao_id)
    AND (d.reserva_id,i.equipamento_id,d.data_devolucao)=(NEW.reserva_id,NEW.equipamento_id,NEW.confirmado_em)
    AND NEW.quantidade_afetada = CASE NEW.tipo WHEN 'AVARIA' THEN i.quantidade_avariada WHEN 'PERDA' THEN i.quantidade_perdida END
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'incident-return-item-mismatch';
  END IF;
  IF NEW.tipo = 'ATRASO' AND NEW.confirmado_em IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM devolucoes d JOIN reservas r ON (d.empresa_id,d.reserva_id)=(r.empresa_id,r.id)
    WHERE (r.empresa_id,r.id)=(NEW.empresa_id,NEW.reserva_id)
      AND d.data_devolucao = NEW.confirmado_em AND d.data_devolucao > r.data_fim
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'incident-delay-mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ocorrencias_validar_origem BEFORE INSERT OR UPDATE ON ocorrencias
FOR EACH ROW EXECUTE FUNCTION validar_origem_ocorrencia();

CREATE FUNCTION validar_cobranca_operacional() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (OLD.status = 'CANCELADA' OR
    (OLD.id,OLD.empresa_id,OLD.ocorrencia_id,OLD.registrado_por_id,OLD.descricao,OLD.valor,OLD.criado_em)
    IS DISTINCT FROM (NEW.id,NEW.empresa_id,NEW.ocorrencia_id,NEW.registrado_por_id,NEW.descricao,NEW.valor,NEW.criado_em)) THEN
    RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'charge-history-immutable';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM ocorrencias o WHERE (o.empresa_id,o.id)=(NEW.empresa_id,NEW.ocorrencia_id)
    AND o.confirmado_em IS NOT NULL AND o.status <> 'DESCARTADA')
    OR (NEW.status = 'CANCELADA' AND NOT EXISTS (
      SELECT 1 FROM usuarios u WHERE (u.empresa_id,u.id)=(NEW.empresa_id,NEW.cancelado_por_id) AND u.perfil = 'ADMINISTRADOR'
    )) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'charge-origin-invalid';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cobrancas_validar_origem BEFORE INSERT OR UPDATE ON cobrancas_adicionais
FOR EACH ROW EXECUTE FUNCTION validar_cobranca_operacional();

CREATE FUNCTION validar_manutencao_operacional() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (OLD.status = 'CONCLUIDA' OR
    (OLD.id,OLD.empresa_id,OLD.equipamento_id,OLD.ocorrencia_id,OLD.registrado_por_id,OLD.quantidade,OLD.data_inicio,OLD.criado_em)
    IS DISTINCT FROM (NEW.id,NEW.empresa_id,NEW.equipamento_id,NEW.ocorrencia_id,NEW.registrado_por_id,NEW.quantidade,NEW.data_inicio,NEW.criado_em)) THEN
    RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'maintenance-history-immutable';
  END IF;
  IF NEW.ocorrencia_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM ocorrencias o WHERE (o.empresa_id,o.id,o.equipamento_id)=(NEW.empresa_id,NEW.ocorrencia_id,NEW.equipamento_id)
    AND o.tipo = 'AVARIA' AND o.confirmado_em <= NEW.data_inicio AND o.status NOT IN ('DESCARTADA','RESOLVIDA')
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'maintenance-origin-invalid';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER manutencoes_validar_origem BEFORE INSERT OR UPDATE ON manutencoes
FOR EACH ROW EXECUTE FUNCTION validar_manutencao_operacional();

CREATE FUNCTION validar_regularizacao_operacional() RETURNS trigger LANGUAGE plpgsql AS $$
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
      AND m.ocorrencia_id IS NOT DISTINCT FROM NEW.ocorrencia_id AND u.perfil='ADMINISTRADOR'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'resolution-stock-movement-invalid';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER regularizacoes_validar_origem BEFORE INSERT ON regularizacoes_ocorrencia
FOR EACH ROW EXECUTE FUNCTION validar_regularizacao_operacional();

CREATE TRIGGER ocorrencias_sem_exclusao BEFORE DELETE ON ocorrencias FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER cobrancas_sem_exclusao BEFORE DELETE ON cobrancas_adicionais FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER manutencoes_sem_exclusao BEFORE DELETE ON manutencoes FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER regularizacoes_imutaveis BEFORE UPDATE OR DELETE ON regularizacoes_ocorrencia FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();

-- Reject incomplete historical inspection instead of manufacturing inventory events.
DO $$
DECLARE inconsistencias text;
BEGIN
  SELECT string_agg(d.id::text, ', ' ORDER BY d.id) INTO inconsistencias
  FROM devolucoes d
  JOIN reservas r ON (d.empresa_id,d.reserva_id)=(r.empresa_id,r.id)
  JOIN entregas e ON (d.empresa_id,d.reserva_id)=(e.empresa_id,e.reserva_id)
  WHERE r.status <> 'FINALIZADA' OR d.data_devolucao < e.data_entrega OR
    EXISTS (
      WITH esperado AS (
        SELECT equipamento_id, sum(quantidade) AS quantidade FROM (
          SELECT ir.equipamento_id, ie.quantidade_entregue::bigint AS quantidade
          FROM itens_entrega ie JOIN itens_reserva ir ON (ie.empresa_id,ie.item_reserva_id)=(ir.empresa_id,ir.id)
          WHERE ie.empresa_id=d.empresa_id AND ie.entrega_id=e.id AND ir.equipamento_id IS NOT NULL
          UNION ALL
          SELECT cp.equipamento_id, cp.quantidade_por_kit::bigint * ie.quantidade_entregue
          FROM itens_entrega ie JOIN componentes_item_reserva cp ON (ie.empresa_id,ie.item_reserva_id)=(cp.empresa_id,cp.item_reserva_id)
          WHERE ie.empresa_id=d.empresa_id AND ie.entrega_id=e.id
        ) demanda GROUP BY equipamento_id
      ), conferido AS (
        SELECT equipamento_id, quantidade_devolvida::bigint + quantidade_perdida AS quantidade
        FROM itens_devolucao WHERE empresa_id=d.empresa_id AND devolucao_id=d.id
      )
      SELECT 1 FROM esperado FULL JOIN conferido USING (equipamento_id)
      WHERE esperado.quantidade IS DISTINCT FROM conferido.quantidade
    ) OR NOT EXISTS (SELECT 1 FROM itens_devolucao i WHERE (i.empresa_id,i.devolucao_id)=(d.empresa_id,d.id))
    OR EXISTS (SELECT 1 FROM itens_reserva i LEFT JOIN itens_entrega ie
      ON (i.empresa_id,i.id, e.id)=(ie.empresa_id,ie.item_reserva_id,ie.entrega_id)
      WHERE (i.empresa_id,i.reserva_id)=(d.empresa_id,d.reserva_id) AND ie.id IS NULL);
  IF inconsistencias IS NOT NULL THEN
    RAISE EXCEPTION 'Devoluções históricas inconsistentes: %', inconsistencias;
  END IF;
END $$;

INSERT INTO ocorrencias (empresa_id,reserva_id,registrado_por_id,tipo,origem,status,descricao,confirmado_em)
SELECT d.empresa_id,d.reserva_id,d.registrado_por_id,'ATRASO','VISTORIA','PENDENTE',
  'Devolução após o término contratado.',d.data_devolucao
FROM devolucoes d JOIN reservas r ON (d.empresa_id,d.reserva_id)=(r.empresa_id,r.id)
WHERE d.data_devolucao > r.data_fim;

INSERT INTO ocorrencias (empresa_id,reserva_id,item_devolucao_id,equipamento_id,registrado_por_id,tipo,origem,status,descricao,quantidade_afetada,confirmado_em)
SELECT d.empresa_id,d.reserva_id,i.id,i.equipamento_id,d.registrado_por_id,resultado.tipo,'VISTORIA','PENDENTE',
  resultado.descricao,resultado.quantidade,d.data_devolucao
FROM itens_devolucao i JOIN devolucoes d ON (i.empresa_id,i.devolucao_id)=(d.empresa_id,d.id)
CROSS JOIN LATERAL (VALUES
  ('AVARIA'::tipo_ocorrencia,i.quantidade_avariada,i.descricao_avaria),
  ('PERDA'::tipo_ocorrencia,i.quantidade_perdida,i.descricao_perda)
) resultado(tipo,quantidade,descricao)
WHERE resultado.quantidade > 0;

COMMIT;

