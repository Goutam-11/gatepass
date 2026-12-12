/*
  D33: the city is a column, not decoration.

  Prisma generated this migration as a single `ADD COLUMN ... NOT NULL`, which
  cannot run on a table that already holds rows. The column therefore lands
  nullable, is backfilled from the venue every row already has, and only then
  becomes NOT NULL — so no real event keeps a null city and no value is
  invented for one.

  The city is the venue's last comma-separated segment, trimmed:

      'Jawahar Kala Kendra, Jaipur'  ->  'Jaipur'
      'Pune Convention Centre'       ->  'Pune Convention Centre'

  A segment that is empty after trimming ('Some Hall, ') falls back to the
  venue itself, and `left(..., 80)` keeps the result inside the column's width
  rather than failing the migration on a venue with no comma and a name longer
  than a city has any business being.
*/
ALTER TABLE "events" ADD COLUMN "city" VARCHAR(80);

UPDATE "events"
SET "city" = left(
  COALESCE(NULLIF(btrim(split_part("venue", ',', -1)), ''), btrim("venue")),
  80
);

ALTER TABLE "events" ALTER COLUMN "city" SET NOT NULL;

-- CreateIndex: the public list filters by city and orders by start time.
CREATE INDEX "events_city_starts_at_idx" ON "events"("city", "starts_at");
