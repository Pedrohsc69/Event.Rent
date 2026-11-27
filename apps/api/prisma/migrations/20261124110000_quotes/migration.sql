BEGIN;

-- CreateEnum
CREATE TYPE "status_orcamento" AS ENUM ('RASCUNHO', 'ENVIADO', 'APROVADO', 'RECUSADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "tipo_item_orcamento" AS ENUM ('EQUIPAMENTO', 'KIT');

-- CreateTable
CREATE TABLE "orcamentos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "evento_id" UUID NOT NULL,
    "data_inicio_locacao" TIMESTAMPTZ(3) NOT NULL,
    "data_fim_locacao" TIMESTAMPTZ(3) NOT NULL,
    "numero_diarias" INTEGER NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,
    "status" "status_orcamento" NOT NULL DEFAULT 'RASCUNHO',
    "revisao" INTEGER NOT NULL DEFAULT 1,
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orcamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_orcamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "orcamento_id" UUID NOT NULL,
    "tipo_item" "tipo_item_orcamento" NOT NULL,
    "equipamento_id" UUID,
    "kit_id" UUID,
    "descricao_item" VARCHAR(150) NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "valor_diaria" DECIMAL(12,2) NOT NULL,
    "numero_diarias" INTEGER NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "itens_orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "componentes_item_orcamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "item_orcamento_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "nome_equipamento" VARCHAR(150) NOT NULL,
    "quantidade_por_kit" INTEGER NOT NULL,

    CONSTRAINT "componentes_item_orcamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "orcamentos_empresa_id_status_idx" ON "orcamentos"("empresa_id", "status");

-- CreateIndex
CREATE INDEX "orcamentos_empresa_id_cliente_id_idx" ON "orcamentos"("empresa_id", "cliente_id");

-- CreateIndex
CREATE INDEX "orcamentos_empresa_id_evento_id_idx" ON "orcamentos"("empresa_id", "evento_id");

-- CreateIndex
CREATE INDEX "orcamentos_empresa_id_data_inicio_locacao_data_fim_locacao_idx" ON "orcamentos"("empresa_id", "data_inicio_locacao", "data_fim_locacao");

-- CreateIndex
CREATE INDEX "orcamentos_empresa_id_criado_em_id_idx" ON "orcamentos"("empresa_id", "criado_em", "id");

-- CreateIndex
CREATE UNIQUE INDEX "orcamentos_empresa_id_id_key" ON "orcamentos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "itens_orcamento_empresa_id_orcamento_id_idx" ON "itens_orcamento"("empresa_id", "orcamento_id");

-- CreateIndex
CREATE INDEX "itens_orcamento_empresa_id_equipamento_id_idx" ON "itens_orcamento"("empresa_id", "equipamento_id");

-- CreateIndex
CREATE INDEX "itens_orcamento_empresa_id_kit_id_idx" ON "itens_orcamento"("empresa_id", "kit_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_orcamento_empresa_id_id_key" ON "itens_orcamento"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "componentes_item_orcamento_empresa_id_equipamento_id_idx" ON "componentes_item_orcamento"("empresa_id", "equipamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "componentes_item_orcamento_empresa_id_item_orcamento_id_equ_key" ON "componentes_item_orcamento"("empresa_id", "item_orcamento_id", "equipamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_empresa_id_id_key" ON "clientes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "eventos_empresa_id_id_key" ON "eventos"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_cliente_id_fkey" FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "clientes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_evento_id_fkey" FOREIGN KEY ("empresa_id", "evento_id") REFERENCES "eventos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_orcamento" ADD CONSTRAINT "itens_orcamento_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_orcamento" ADD CONSTRAINT "itens_orcamento_empresa_id_orcamento_id_fkey" FOREIGN KEY ("empresa_id", "orcamento_id") REFERENCES "orcamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_orcamento" ADD CONSTRAINT "itens_orcamento_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_orcamento" ADD CONSTRAINT "itens_orcamento_empresa_id_kit_id_fkey" FOREIGN KEY ("empresa_id", "kit_id") REFERENCES "kits"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_orcamento" ADD CONSTRAINT "componentes_item_orcamento_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_orcamento" ADD CONSTRAINT "componentes_item_orcamento_empresa_id_item_orcamento_id_fkey" FOREIGN KEY ("empresa_id", "item_orcamento_id") REFERENCES "itens_orcamento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_orcamento" ADD CONSTRAINT "componentes_item_orcamento_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "orcamentos"
  ADD CONSTRAINT "orcamentos_periodo_valido" CHECK ("data_fim_locacao" > "data_inicio_locacao"),
  ADD CONSTRAINT "orcamentos_diarias_positivas" CHECK ("numero_diarias" > 0),
  ADD CONSTRAINT "orcamentos_total_valido" CHECK ("valor_total" >= 0 AND "valor_total" <> 'NaN'::numeric),
  ADD CONSTRAINT "orcamentos_revisao_valida" CHECK ("revisao" >= 1);

ALTER TABLE "itens_orcamento"
  ADD CONSTRAINT "itens_orcamento_referencia_exclusiva" CHECK (
    ("tipo_item" = 'EQUIPAMENTO' AND "equipamento_id" IS NOT NULL AND "kit_id" IS NULL)
    OR ("tipo_item" = 'KIT' AND "kit_id" IS NOT NULL AND "equipamento_id" IS NULL)
  ),
  ADD CONSTRAINT "itens_orcamento_quantidade_positiva" CHECK ("quantidade" > 0),
  ADD CONSTRAINT "itens_orcamento_diarias_positivas" CHECK ("numero_diarias" > 0),
  ADD CONSTRAINT "itens_orcamento_diaria_valida" CHECK ("valor_diaria" >= 0 AND "valor_diaria" <> 'NaN'::numeric),
  ADD CONSTRAINT "itens_orcamento_total_valido" CHECK ("valor_total" >= 0 AND "valor_total" <> 'NaN'::numeric),
  ADD CONSTRAINT "itens_orcamento_subtotal_consistente" CHECK ("valor_total" = "valor_diaria" * "quantidade" * "numero_diarias");

ALTER TABLE "componentes_item_orcamento"
  ADD CONSTRAINT "componentes_item_orcamento_quantidade_positiva" CHECK ("quantidade_por_kit" > 0);

COMMIT;
