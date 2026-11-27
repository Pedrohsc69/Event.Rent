BEGIN;

LOCK TABLE "orcamentos" IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE "eventos" IN ACCESS EXCLUSIVE MODE;

-- Recover customer IDs only when all historical quotes agree.
UPDATE "eventos" AS evento
SET "cliente_id" = origem.cliente_id
FROM (
    SELECT "empresa_id", "evento_id", (array_agg(DISTINCT "cliente_id"))[1] AS cliente_id
    FROM "orcamentos"
    GROUP BY "empresa_id", "evento_id"
    HAVING count(DISTINCT "cliente_id") = 1
) AS origem
WHERE evento."empresa_id" = origem."empresa_id"
  AND evento."id" = origem."evento_id"
  AND evento."cliente_id" IS NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "orcamentos" AS o
        JOIN "eventos" AS e ON e."empresa_id" = o."empresa_id" AND e."id" = o."evento_id"
        WHERE e."cliente_id" IS NOT NULL AND e."cliente_id" <> o."cliente_id"
    ) OR EXISTS (
        SELECT 1 FROM "orcamentos"
        GROUP BY "empresa_id", "evento_id"
        HAVING count(DISTINCT "cliente_id") > 1
    ) THEN
        RAISE EXCEPTION 'event-customer-history-conflict';
    END IF;

    IF EXISTS (SELECT 1 FROM "eventos" WHERE "cliente_id" IS NULL) THEN
        RAISE EXCEPTION 'event-customer-association-required';
    END IF;
END $$;

ALTER TABLE "eventos" ALTER COLUMN "cliente_id" SET NOT NULL;
CREATE UNIQUE INDEX "eventos_empresa_id_cliente_id_id_key" ON "eventos" ("empresa_id", "cliente_id", "id");
CREATE INDEX "eventos_empresa_id_cliente_id_status_idx" ON "eventos" ("empresa_id", "cliente_id", "status");

ALTER TABLE "orcamentos" ADD CONSTRAINT "orcamentos_empresa_id_cliente_id_evento_id_fkey"
    FOREIGN KEY ("empresa_id", "cliente_id", "evento_id") REFERENCES "eventos" ("empresa_id", "cliente_id", "id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "orcamentos" DROP CONSTRAINT "orcamentos_empresa_id_evento_id_fkey";

COMMIT;
