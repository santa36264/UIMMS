/**
 * Prisma client accessor.
 *
 * STAGE 01 has no database-backed endpoints, so the Prisma client is not
 * instantiated during normal server startup. It is created lazily when a
 * future module needs it. No business models exist yet, so `prisma generate`
 * will not emit a client until the database schema is introduced in a later
 * stage. Database connectivity for this stage is verified with the Prisma
 * CLI (e.g. `prisma migrate status`, `prisma db execute`).
 */
export default function getPrisma() {
  throw new Error(
    'Prisma client is not available yet. Business models will be added in the database schema stage.'
  );
}
