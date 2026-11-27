BEGIN;

-- CreateTable
CREATE TABLE "entregas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "registrado_por_id" UUID NOT NULL,
    "data_entrega" TIMESTAMPTZ(3) NOT NULL,
    "responsavel_recebimento" VARCHAR(150) NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entregas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devolucoes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "registrado_por_id" UUID NOT NULL,
    "data_devolucao" TIMESTAMPTZ(3) NOT NULL,
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devolucoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_entrega" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "entrega_id" UUID NOT NULL,
    "item_reserva_id" UUID NOT NULL,
    "quantidade_entregue" INTEGER NOT NULL,

    CONSTRAINT "itens_entrega_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_devolucao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "devolucao_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "quantidade_devolvida" INTEGER NOT NULL,
    "quantidade_avariada" INTEGER NOT NULL DEFAULT 0,
    "quantidade_perdida" INTEGER NOT NULL DEFAULT 0,
    "descricao_avaria" TEXT,
    "descricao_perda" TEXT,

    CONSTRAINT "itens_devolucao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "entregas_reserva_id_key" ON "entregas"("reserva_id");

-- CreateIndex
CREATE INDEX "entregas_empresa_id_registrado_por_id_idx" ON "entregas"("empresa_id", "registrado_por_id");

-- CreateIndex
CREATE INDEX "entregas_empresa_id_data_entrega_idx" ON "entregas"("empresa_id", "data_entrega");

-- CreateIndex
CREATE UNIQUE INDEX "entregas_empresa_id_id_key" ON "entregas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "entregas_empresa_id_reserva_id_key" ON "entregas"("empresa_id", "reserva_id");

-- CreateIndex
CREATE UNIQUE INDEX "devolucoes_reserva_id_key" ON "devolucoes"("reserva_id");

-- CreateIndex
CREATE INDEX "devolucoes_empresa_id_registrado_por_id_idx" ON "devolucoes"("empresa_id", "registrado_por_id");

-- CreateIndex
CREATE INDEX "devolucoes_empresa_id_data_devolucao_idx" ON "devolucoes"("empresa_id", "data_devolucao");

-- CreateIndex
CREATE UNIQUE INDEX "devolucoes_empresa_id_id_key" ON "devolucoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "devolucoes_empresa_id_reserva_id_key" ON "devolucoes"("empresa_id", "reserva_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_entrega_item_reserva_id_key" ON "itens_entrega"("item_reserva_id");

-- CreateIndex
CREATE INDEX "itens_entrega_empresa_id_entrega_id_idx" ON "itens_entrega"("empresa_id", "entrega_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_entrega_empresa_id_item_reserva_id_key" ON "itens_entrega"("empresa_id", "item_reserva_id");

-- CreateIndex
CREATE INDEX "itens_devolucao_empresa_id_devolucao_id_idx" ON "itens_devolucao"("empresa_id", "devolucao_id");

-- CreateIndex
CREATE INDEX "itens_devolucao_empresa_id_equipamento_id_idx" ON "itens_devolucao"("empresa_id", "equipamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_devolucao_devolucao_id_equipamento_id_key" ON "itens_devolucao"("devolucao_id", "equipamento_id");

-- AddForeignKey
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_empresa_id_reserva_id_fkey" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "devolucoes" ADD CONSTRAINT "devolucoes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "devolucoes" ADD CONSTRAINT "devolucoes_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "devolucoes" ADD CONSTRAINT "devolucoes_empresa_id_reserva_id_fkey" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "devolucoes" ADD CONSTRAINT "devolucoes_empresa_id_entrega_reserva_fkey" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "entregas"("empresa_id", "reserva_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_entrega" ADD CONSTRAINT "itens_entrega_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_entrega" ADD CONSTRAINT "itens_entrega_empresa_id_entrega_id_fkey" FOREIGN KEY ("empresa_id", "entrega_id") REFERENCES "entregas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_entrega" ADD CONSTRAINT "itens_entrega_empresa_id_item_reserva_id_fkey" FOREIGN KEY ("empresa_id", "item_reserva_id") REFERENCES "itens_reserva"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_devolucao" ADD CONSTRAINT "itens_devolucao_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_devolucao" ADD CONSTRAINT "itens_devolucao_empresa_id_devolucao_id_fkey" FOREIGN KEY ("empresa_id", "devolucao_id") REFERENCES "devolucoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_devolucao" ADD CONSTRAINT "itens_devolucao_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE entregas ADD CONSTRAINT entregas_responsavel_valido
  CHECK (responsavel_recebimento ~ '[^[:space:]]');
ALTER TABLE itens_entrega ADD CONSTRAINT itens_entrega_quantidade_positiva
  CHECK (quantidade_entregue > 0);
ALTER TABLE itens_devolucao
  ADD CONSTRAINT itens_devolucao_quantidades_validas CHECK (
    quantidade_devolvida >= 0 AND quantidade_avariada >= 0 AND quantidade_perdida >= 0
    AND quantidade_avariada <= quantidade_devolvida
  ),
  ADD CONSTRAINT itens_devolucao_descricao_avaria CHECK (
    quantidade_avariada = 0 OR (descricao_avaria IS NOT NULL AND descricao_avaria ~ '[^[:space:]]')
  ),
  ADD CONSTRAINT itens_devolucao_descricao_perda CHECK (
    quantidade_perdida = 0 OR (descricao_perda IS NOT NULL AND descricao_perda ~ '[^[:space:]]')
  );

CREATE FUNCTION validar_item_entrega() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM entregas e JOIN itens_reserva i
      ON i.empresa_id=e.empresa_id AND i.reserva_id=e.reserva_id
    WHERE e.empresa_id=NEW.empresa_id AND e.id=NEW.entrega_id AND i.id=NEW.item_reserva_id
      AND i.quantidade=NEW.quantidade_entregue
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='delivery-item-reservation-mismatch';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER itens_entrega_validar_origem BEFORE INSERT ON itens_entrega
FOR EACH ROW EXECUTE FUNCTION validar_item_entrega();

CREATE FUNCTION validar_item_devolucao() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE esperado bigint;
BEGIN
  SELECT sum(total.quantity) INTO esperado FROM (
    SELECT ie.quantidade_entregue::bigint AS quantity
    FROM devolucoes d JOIN entregas e ON e.empresa_id=d.empresa_id AND e.reserva_id=d.reserva_id
    JOIN itens_entrega ie ON ie.empresa_id=e.empresa_id AND ie.entrega_id=e.id
    JOIN itens_reserva i ON i.empresa_id=ie.empresa_id AND i.id=ie.item_reserva_id
    WHERE d.empresa_id=NEW.empresa_id AND d.id=NEW.devolucao_id AND i.equipamento_id=NEW.equipamento_id
    UNION ALL
    SELECT ie.quantidade_entregue::bigint * c.quantidade_por_kit
    FROM devolucoes d JOIN entregas e ON e.empresa_id=d.empresa_id AND e.reserva_id=d.reserva_id
    JOIN itens_entrega ie ON ie.empresa_id=e.empresa_id AND ie.entrega_id=e.id
    JOIN componentes_item_reserva c ON c.empresa_id=ie.empresa_id AND c.item_reserva_id=ie.item_reserva_id
    WHERE d.empresa_id=NEW.empresa_id AND d.id=NEW.devolucao_id AND c.equipamento_id=NEW.equipamento_id
  ) AS total;
  IF esperado IS NULL OR esperado <> NEW.quantidade_devolvida::bigint + NEW.quantidade_perdida THEN
    RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='return-item-delivery-mismatch';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER itens_devolucao_validar_entrega BEFORE INSERT ON itens_devolucao
FOR EACH ROW EXECUTE FUNCTION validar_item_devolucao();

CREATE FUNCTION impedir_alteracao_historico_operacional() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE='23001', MESSAGE='handoff-history-immutable';
END $$;

CREATE TRIGGER entregas_origem_imutavel
BEFORE UPDATE ON entregas FOR EACH ROW
WHEN ((OLD.empresa_id,OLD.reserva_id,OLD.registrado_por_id) IS DISTINCT FROM (NEW.empresa_id,NEW.reserva_id,NEW.registrado_por_id))
EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER devolucoes_origem_imutavel
BEFORE UPDATE ON devolucoes FOR EACH ROW
WHEN ((OLD.empresa_id,OLD.reserva_id,OLD.registrado_por_id) IS DISTINCT FROM (NEW.empresa_id,NEW.reserva_id,NEW.registrado_por_id))
EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER itens_entrega_imutaveis
BEFORE UPDATE OR DELETE ON itens_entrega FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();
CREATE TRIGGER itens_devolucao_imutaveis
BEFORE UPDATE OR DELETE ON itens_devolucao FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_historico_operacional();

COMMIT;
