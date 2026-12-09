import { HoneypotCheck, LinkCheck, SubmitTimingCheck } from './checks'
import { ALLOW, type CommentSubmission, type SpamCheck, type SpamCheckResult, type SpamVerdict } from './types'

const SEVERITY: Record<SpamVerdict, number> = { allow: 0, moderate: 1, reject: 2 }

export interface GuardResult extends SpamCheckResult {
  check?: string
}

/**
 * Runs every check and returns the most severe verdict.
 * Add or remove checks without touching the API route.
 */
export class CommentGuard {
  constructor(private readonly checks: readonly SpamCheck[]) {}

  evaluate(submission: CommentSubmission, now = Date.now()): GuardResult {
    let worst: GuardResult = ALLOW
    for (const check of this.checks) {
      const result = check.check(submission, now)
      if (SEVERITY[result.verdict] > SEVERITY[worst.verdict]) {
        worst = { ...result, check: check.name }
        if (worst.verdict === 'reject') break
      }
    }
    return worst
  }
}

export const defaultCommentGuard = new CommentGuard([
  new HoneypotCheck(),
  new SubmitTimingCheck(),
  new LinkCheck(),
])
