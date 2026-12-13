-- Idempotency-Key support for POST /api/events/:id/book.
--
-- Additive on purpose: the column lands nullable and the unique index is created
-- in the same migration, so existing bookings (all NULL) keep working and no row
-- is rewritten. The deploy order is column first, code second (expand before
-- contract): an old Worker keeps inserting NULLs and is unaffected.
--
-- Postgres treats NULLs as distinct in a unique index, so keyless bookings never
-- collide and a partial index would add nothing. The key is unique per user,
-- never globally: two customers may choose the same opaque string.
ALTER TABLE "bookings" ADD COLUMN "idempotency_key" TEXT;

CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key" ON "bookings"("user_id", "idempotency_key");
