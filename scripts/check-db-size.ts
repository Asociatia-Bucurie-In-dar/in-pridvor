/**
 * Prints the database size and its biggest tables (read-only).
 *
 *   pnpm tsx scripts/check-db-size.ts
 *
 * Reads POSTGRES_URL from .env (get it with `vercel env pull .env` or from the
 * Neon console). Version tables (_posts_v*, _pages_v*) hold saved revisions.
 */
import 'dotenv/config'
import pg from 'pg'

const connectionString = process.env.POSTGRES_URL
if (!connectionString) {
  console.error('POSTGRES_URL is not set')
  process.exit(1)
}

const client = new pg.Client({ connectionString })
await client.connect()

try {
  const { rows: total } = await client.query(
    `SELECT pg_size_pretty(pg_database_size(current_database())) AS size`,
  )
  console.log(`Database size: ${total[0].size}\n`)

  const { rows: tables } = await client.query(`
    SELECT relname AS table,
           pg_size_pretty(pg_total_relation_size(relid)) AS size,
           n_live_tup AS rows
    FROM pg_stat_user_tables
    ORDER BY pg_total_relation_size(relid) DESC
    LIMIT 15
  `)
  console.table(tables)

  const { rows: versions } = await client.query(`
    SELECT count(*)::int AS versions, count(DISTINCT parent_id)::int AS posts
    FROM _posts_v
  `)
  console.log(`Post versions: ${versions[0].versions} for ${versions[0].posts} posts`)
} finally {
  await client.end()
}
