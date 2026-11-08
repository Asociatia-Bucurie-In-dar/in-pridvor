/**
 * Buffers post view counts in Upstash Redis so a page view never wakes Postgres.
 *
 * Views are added to one Redis hash (post id -> pending views). Once a day the
 * /api/flush-views cron moves that hash aside, adds the totals to Postgres in a
 * single statement and deletes it, which resets the counters to zero.
 *
 * Talks to the Upstash REST API with fetch, so no extra dependency is needed.
 * Connecting Upstash from the Vercel Marketplace sets KV_REST_API_URL /
 * KV_REST_API_TOKEN; a database created on upstash.com uses the UPSTASH_* names.
 */

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

/** Views counted since the last flush. */
export const PENDING_VIEWS_KEY = 'post-views:pending'
/** Views taken by a flush that hasn't reached Postgres yet; retried on the next run. */
export const FLUSHING_VIEWS_KEY = 'post-views:flushing'

export const isViewBufferConfigured = Boolean(REDIS_URL && REDIS_TOKEN)

type RedisReply<T> = { result: T; error?: undefined } | { result?: undefined; error: string }

/** Runs one Redis command. Redis errors are returned, network/auth failures throw. */
export const redis = async <T>(command: (string | number)[]): Promise<RedisReply<T>> => {
  const response = await fetch(REDIS_URL!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(command),
    cache: 'no-store',
  })

  // Upstash answers command errors (e.g. RENAME of a missing key) with 400 + { error }.
  if (!response.ok && response.status !== 400) {
    throw new Error(`Upstash request failed: ${response.status} ${response.statusText}`)
  }
  return (await response.json()) as RedisReply<T>
}

export const bufferPostView = async (postId: number) => {
  const reply = await redis<number>(['HINCRBY', PENDING_VIEWS_KEY, postId, 1])
  if (reply.error) throw new Error(reply.error)
}
