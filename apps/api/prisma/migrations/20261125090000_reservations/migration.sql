BEGIN;

-- CreateEnum
CREATE TYPE "status_reserva" AS ENUM ('CONFIRMADA', 'EM_ANDAMENTO', 'FINALIZADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "reservas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "orcamento_id" UUID NOT NULL,
    "data_inicio" TIMESTAMPTZ(3) NOT NULL,
    "data_fim" TIMESTAMPTZ(3) NOT NULL,
    "numero_diarias" INTEGER NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,
    "status" "status_reserva" NOT NULL DEFAULT 'CONFIRMADA',
    "observacoes" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_reserva" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "item_orcamento_id" UUID NOT NULL,
    "tipo_item" "tipo_item_orcamento" NOT NULL,
    "equipamento_id" UUID,
    "kit_id" UUID,
    "descricao_item" VARCHAR(150) NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "valor_diaria" DECIMAL(12,2) NOT NULL,
    "numero_diarias" INTEGER NOT NULL,
    "valor_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "itens_reserva_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "componentes_item_reserva" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "item_reserva_id" UUID NOT NULL,
    "equipamento_id" UUID NOT NULL,
    "nome_equipamento" VARCHAR(150) NOT NULL,
    "quantidade_por_kit" INTEGER NOT NULL,

    CONSTRAINT "componentes_item_reserva_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservas_orcamento_id_key" ON "reservas"("orcamento_id");

-- CreateIndex
CREATE INDEX "reservas_empresa_id_status_data_fim_data_inicio_idx" ON "reservas"("empresa_id", "status", "data_fim", "data_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "reservas_empresa_id_id_key" ON "reservas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "reservas_empresa_id_orcamento_id_key" ON "reservas"("empresa_id", "orcamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_reserva_item_orcamento_id_key" ON "itens_reserva"("item_orcamento_id");

-- CreateIndex
CREATE INDEX "itens_reserva_empresa_id_reserva_id_idx" ON "itens_reserva"("empresa_id", "reserva_id");

-- CreateIndex
CREATE INDEX "itens_reserva_empresa_id_equipamento_id_idx" ON "itens_reserva"("empresa_id", "equipamento_id");

-- CreateIndex
CREATE INDEX "itens_reserva_empresa_id_kit_id_idx" ON "itens_reserva"("empresa_id", "kit_id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_reserva_empresa_id_id_key" ON "itens_reserva"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "itens_reserva_empresa_id_item_orcamento_id_key" ON "itens_reserva"("empresa_id", "item_orcamento_id");

-- CreateIndex
CREATE INDEX "componentes_item_reserva_empresa_id_equipamento_id_idx" ON "componentes_item_reserva"("empresa_id", "equipamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "componentes_item_reserva_empresa_id_item_reserva_id_equipam_key" ON "componentes_item_reserva"("empresa_id", "item_reserva_id", "equipamento_id");

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_empresa_id_orcamento_id_fkey" FOREIGN KEY ("empresa_id", "orcamento_id") REFERENCES "orcamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_reserva" ADD CONSTRAINT "itens_reserva_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_reserva" ADD CONSTRAINT "itens_reserva_empresa_id_reserva_id_fkey" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_reserva" ADD CONSTRAINT "itens_reserva_empresa_id_item_orcamento_id_fkey" FOREIGN KEY ("empresa_id", "item_orcamento_id") REFERENCES "itens_orcamento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_reserva" ADD CONSTRAINT "itens_reserva_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_reserva" ADD CONSTRAINT "itens_reserva_empresa_id_kit_id_fkey" FOREIGN KEY ("empresa_id", "kit_id") REFERENCES "kits"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_reserva" ADD CONSTRAINT "componentes_item_reserva_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_reserva" ADD CONSTRAINT "componentes_item_reserva_empresa_id_item_reserva_id_fkey" FOREIGN KEY ("empresa_id", "item_reserva_id") REFERENCES "itens_reserva"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "componentes_item_reserva" ADD CONSTRAINT "componentes_item_reserva_empresa_id_equipamento_id_fkey" FOREIGN KEY ("empresa_id", "equipamento_id") REFERENCES "equipamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE reservas
  ADD CONSTRAINT reservas_periodo_valido CHECK (data_fim > data_inicio),
  ADD CONSTRAINT reservas_diarias_positivas CHECK (numero_diarias > 0),
  ADD CONSTRAINT reservas_total_valido CHECK (valor_total >= 0 AND valor_total <> 'NaN'::numeric);

ALTER TABLE itens_reserva
  ADD CONSTRAINT itens_reserva_referencia_exclusiva CHECK (
    (tipo_item = 'EQUIPAMENTO' AND equipamento_id IS NOT NULL AND kit_id IS NULL)
    OR (tipo_item = 'KIT' AND kit_id IS NOT NULL AND equipamento_id IS NULL)
  ),
  ADD CONSTRAINT itens_reserva_quantidade_positiva CHECK (quantidade > 0),
  ADD CONSTRAINT itens_reserva_diarias_positivas CHECK (numero_diarias > 0),
  ADD CONSTRAINT itens_reserva_diaria_valida CHECK (valor_diaria >= 0 AND valor_diaria <> 'NaN'::numeric),
  ADD CONSTRAINT itens_reserva_total_valido CHECK (valor_total >= 0 AND valor_total <> 'NaN'::numeric),
  ADD CONSTRAINT itens_reserva_subtotal_consistente CHECK (valor_total = valor_diaria * quantidade * numero_diarias);

ALTER TABLE componentes_item_reserva
  ADD CONSTRAINT componentes_item_reserva_quantidade_positiva CHECK (quantidade_por_kit > 0);

-- Verify the relationship across both composite foreign keys without storing the quote twice.
CREATE FUNCTION validar_item_origem_reserva() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM reservas r JOIN itens_orcamento i
      ON i.empresa_id = r.empresa_id AND i.orcamento_id = r.orcamento_id
    WHERE r.empresa_id = NEW.empresa_id AND r.id = NEW.reserva_id AND i.id = NEW.item_orcamento_id
    FOR SHARE OF r, i
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'reservation-item-origin-mismatch';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER itens_reserva_validar_origem
BEFORE INSERT OR UPDATE OF empresa_id, reserva_id, item_orcamento_id ON itens_reserva
FOR EACH ROW EXECUTE FUNCTION validar_item_origem_reserva();

CREATE FUNCTION impedir_alteracao_vinculo_reserva() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'reservation-source-or-item-type-immutable';
END $$;

CREATE TRIGGER reservas_origem_imutavel
BEFORE UPDATE OF orcamento_id ON reservas
FOR EACH ROW WHEN (OLD.orcamento_id IS DISTINCT FROM NEW.orcamento_id)
EXECUTE FUNCTION impedir_alteracao_vinculo_reserva();

CREATE TRIGGER itens_orcamento_origem_imutavel
BEFORE UPDATE OF orcamento_id ON itens_orcamento
FOR EACH ROW WHEN (OLD.orcamento_id IS DISTINCT FROM NEW.orcamento_id)
EXECUTE FUNCTION impedir_alteracao_vinculo_reserva();

CREATE TRIGGER itens_reserva_tipo_imutavel
BEFORE UPDATE OF tipo_item ON itens_reserva
FOR EACH ROW WHEN (OLD.tipo_item IS DISTINCT FROM NEW.tipo_item)
EXECUTE FUNCTION impedir_alteracao_vinculo_reserva();

CREATE FUNCTION validar_componente_reserva() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM itens_reserva WHERE empresa_id = NEW.empresa_id
      AND id = NEW.item_reserva_id AND tipo_item = 'KIT'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'reservation-component-requires-kit';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER componentes_item_reserva_validar_tipo
BEFORE INSERT OR UPDATE OF empresa_id, item_reserva_id ON componentes_item_reserva
FOR EACH ROW EXECUTE FUNCTION validar_componente_reserva();

COMMIT;
