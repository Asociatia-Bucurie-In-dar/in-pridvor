import { getPayload } from 'payload'
import configPromise from '@payload-config'
import { sql, type VercelPostgresAdapter } from '@payloadcms/db-vercel-postgres'

import {
  FLUSHING_VIEWS_KEY,
  isViewBufferConfigured,
  PENDING_VIEWS_KEY,
  redis,
} from '@/utilities/viewBuffer'

/**
 * Daily cron (see vercel.json): adds the view counts buffered in Redis to Postgres
 * and resets them. When nobody viewed a post since the last run, it returns without
 * touching (and waking) the database.
 *
 * The pending hash is renamed before it is read, so views counted during the flush
 * go into a fresh hash for the next run. If the database write fails, the renamed
 * hash stays in Redis and the next run retries it before taking new views.
 */
export const dynamic = 'force-dynamic'

const isAuthorized = (request: Request) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return false // fail closed if no secret configured
  return request.headers.get('authorization') === `Bearer ${secret}`
}

const readFlushingViews = async () => {
  const reply = await redis<string[]>(['HGETALL', FLUSHING_VIEWS_KEY])
  if (reply.error) throw new Error(reply.error)
  return reply.result ?? []
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!isViewBufferConfigured) {
    return Response.json({ success: true, skipped: 'Redis is not configured' })
  }

  try {
    // A leftover hash means the previous flush failed; finish it first.
    let entries = await readFlushingViews()
    if (entries.length === 0) {
      const renamed = await redis<string>(['RENAME', PENDING_VIEWS_KEY, FLUSHING_VIEWS_KEY])
      if (renamed.error) {
        // "no such key": no views since the last flush.
        return Response.json({ success: true, posts: 0, views: 0 })
      }
      entries = await readFlushingViews()
    }

    // HGETALL returns [field, value, field, value, ...].
    const rows: ReturnType<typeof sql>[] = []
    let views = 0
    for (let i = 0; i + 1 < entries.length; i += 2) {
      const postId = Number(entries[i])
      const count = Number(entries[i + 1])
      if (!Number.isInteger(postId) || postId <= 0 || !Number.isInteger(count) || count <= 0) {
        continue
      }
      rows.push(sql`(${postId}::int, ${count}::int)`)
      views += count
    }

    if (rows.length > 0) {
      const payload = await getPayload({ config: configPromise })
      const db = payload.db as unknown as VercelPostgresAdapter

      // Same as the old per-view update, for all posts at once. The latest version
      // row is bumped too, because that is what the admin panel shows and saves back.
      // Ids of deleted posts match nothing and are dropped.
      await db.drizzle.execute(sql`
        WITH pending (id, views) AS (VALUES ${sql.join(rows, sql`, `)}),
        updated AS (
          UPDATE posts
          SET view_count = COALESCE(posts.view_count, 0) + pending.views
          FROM pending
          WHERE posts.id = pending.id
          RETURNING posts.id, posts.view_count
        )
        UPDATE _posts_v
        SET version_view_count = updated.view_count
        FROM updated
        WHERE _posts_v.parent_id = updated.id AND _posts_v.latest = true
      `)
    }

    // Only after Postgres has the counts: this is the reset to zero.
    await redis<number>(['DEL', FLUSHING_VIEWS_KEY])

    return Response.json({ success: true, posts: rows.length, views })
  } catch (error) {
    console.error('Error flushing view counts:', error)
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    )
  }
}
