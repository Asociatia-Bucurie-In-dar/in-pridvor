/**
 * Outcome of a spam check, ordered by severity:
 * - allow:    publish normally
 * - moderate: save as `pending`, an admin approves it in Payload
 * - reject:   drop silently (the bot still gets a success response)
 */
export type SpamVerdict = 'allow' | 'moderate' | 'reject'

export interface CommentSubmission {
  name: string
  email: string
  comment: string
  /** Honeypot field, hidden from humans. Must stay empty. */
  website?: string
  /** Epoch ms when the form was rendered on the client. */
  startedAt?: number
}

export interface SpamCheckResult {
  verdict: SpamVerdict
  reason?: string
}

export interface SpamCheck {
  readonly name: string
  check(submission: CommentSubmission, now: number): SpamCheckResult
}

export const ALLOW: SpamCheckResult = { verdict: 'allow' }
