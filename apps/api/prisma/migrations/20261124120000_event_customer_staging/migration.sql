BEGIN;

ALTER TABLE "eventos" ADD COLUMN "cliente_id" UUID;
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_empresa_id_cliente_id_fkey"
    FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "clientes" ("empresa_id", "id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
