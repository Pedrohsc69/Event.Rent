BEGIN;

-- CreateEnum
CREATE TYPE "status_kit" AS ENUM ('ATIVO', 'INATIVO');

-- CreateEnum
CREATE TYPE "status_evento" AS ENUM ('ATIVO', 'INATIVO');

-- CreateTable
CREATE TABLE "kits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "valor_diaria" DECIMAL(12,2) NOT NULL,
    "status" "status_kit" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_kit" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "kit_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "quantidade" INTEGER NOT NULL,

    CONSTRAINT "itens_kit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "data_inicio" TIMESTAMPTZ(3) NOT NULL,
    "data_fim" TIMESTAMPTZ(3) NOT NULL,
    "local" VARCHAR(250),
    "status" "status_evento" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eventos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kits_empresa_id_status_idx" ON "kits"("empresa_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "kits_empresa_id_id_key" ON "kits"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "itens_kit_empresa_id_equipamento_id_kit_id_idx" ON "itens_kit"("empresa_id", "equipamento_id", "kit_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_kit_empresa_id_kit_id_equipamento_id_key" ON "itens_kit"("empresa_id", "kit_id", "equipamento_id");

-- CreateIndex
CREATE INDEX "eventos_empresa_id_status_idx" ON "eventos"("empresa_id", "status");

-- CreateIndex
CREATE INDEX "eventos_empresa_id_data_inicio_data_fim_idx" ON "eventos"("empresa_id", "data_inicio", "data_fim");

-- AddForeignKey
ALTER TABLE "kits" ADD CONSTRAINT "kits_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_kit" ADD CONSTRAINT "itens_kit_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_kit" ADD CONSTRAINT "itens_kit_empresa_id_kit_id_fkey" FOREIGN KEY ("empresa_id", "kit_id") REFERENCES "kits"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_kit" ADD CONSTRAINT "itens_kit_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "kits" ADD CONSTRAINT "kits_valor_diaria_nonnegative"
    CHECK ("valor_diaria" >= 0 AND "valor_diaria" <> 'NaN'::numeric);
ALTER TABLE "itens_kit" ADD CONSTRAINT "itens_kit_quantidade_positive"
    CHECK ("quantidade" > 0);
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_periodo_valido"
    CHECK ("data_fim" > "data_inicio");

COMMIT;
