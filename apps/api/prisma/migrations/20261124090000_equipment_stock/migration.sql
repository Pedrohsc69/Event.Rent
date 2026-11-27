BEGIN;

-- CreateEnum
CREATE TYPE "status_categoria" AS ENUM ('ATIVA', 'INATIVA');

-- CreateEnum
CREATE TYPE "status_equipamento" AS ENUM ('ATIVO', 'INATIVO');

-- CreateEnum
CREATE TYPE "tipo_movimentacao_estoque" AS ENUM ('ENTRADA', 'BAIXA', 'AJUSTE');

-- CreateTable
CREATE TABLE "categorias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT,
    "status" "status_categoria" NOT NULL DEFAULT 'ATIVA',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipamentos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "categoria_id" UUID NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" TEXT NOT NULL,
    "quantidade_total" INTEGER NOT NULL,
    "valor_diaria" DECIMAL(12,2) NOT NULL,
    "status" "status_equipamento" NOT NULL DEFAULT 'ATIVO',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimentacoes_estoque" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "registrado_por_id" UUID NOT NULL,
    "tipo" "tipo_movimentacao_estoque" NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimentacoes_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "categorias_empresa_id_status_idx" ON "categorias"("empresa_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_empresa_id_id_key" ON "categorias"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "equipamentos_empresa_id_categoria_id_status_idx" ON "equipamentos"("empresa_id", "categoria_id", "status");

-- CreateIndex
CREATE INDEX "equipamentos_empresa_id_status_idx" ON "equipamentos"("empresa_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "equipamentos_empresa_id_id_key" ON "equipamentos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_empresa_id_equipamento_id_criado_em_i_idx" ON "movimentacoes_estoque"("empresa_id", "equipamento_id", "criado_em", "id");

-- CreateIndex
CREATE INDEX "movimentacoes_estoque_empresa_id_registrado_por_id_idx" ON "movimentacoes_estoque"("empresa_id", "registrado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_empresa_id_id_key" ON "usuarios"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "equipamentos" ADD CONSTRAINT "equipamentos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "equipamentos" ADD CONSTRAINT "equipamentos_empresa_id_categoria_id_fkey" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movimentacoes_estoque" ADD CONSTRAINT "movimentacoes_estoque_empresa_id_registrado_por_id_fkey" FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "equipamentos"
    ADD CONSTRAINT "equipamentos_quantidade_total_nonnegative" CHECK ("quantidade_total" >= 0),
    ADD CONSTRAINT "equipamentos_valor_diaria_nonnegative" CHECK ("valor_diaria" >= 0 AND "valor_diaria" <> 'NaN'::numeric);

ALTER TABLE "movimentacoes_estoque"
    ADD CONSTRAINT "movimentacoes_estoque_quantidade_por_tipo" CHECK (
        ("tipo" IN ('ENTRADA', 'BAIXA') AND "quantidade" > 0)
        OR ("tipo" = 'AJUSTE' AND "quantidade" <> 0)
    ),
    ADD CONSTRAINT "movimentacoes_estoque_motivo_preenchido" CHECK ("motivo" ~ '[^[:space:]]');

COMMIT;
