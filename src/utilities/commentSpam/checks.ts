import { ALLOW, type CommentSubmission, type SpamCheck, type SpamCheckResult } from './types'

/** Bots fill every field they find; humans never see this one. */
export class HoneypotCheck implements SpamCheck {
  readonly name = 'honeypot'

  check({ website }: CommentSubmission): SpamCheckResult {
    return website && website.trim() !== ''
      ? { verdict: 'reject', reason: 'honeypot field filled' }
      : ALLOW
  }
}

/** Humans need a few seconds to write a comment; scripts don't. */
export class SubmitTimingCheck implements SpamCheck {
  readonly name = 'timing'

  constructor(private readonly minMs = 3000) {}

  check({ startedAt }: CommentSubmission, now: number): SpamCheckResult {
    // Missing or forged timestamp: likely a direct API call, not our form.
    if (typeof startedAt !== 'number' || !Number.isFinite(startedAt) || startedAt > now) {
      return { verdict: 'moderate', reason: 'missing or invalid form timestamp' }
    }
    return now - startedAt < this.minMs
      ? { verdict: 'reject', reason: 'submitted too fast' }
      : ALLOW
  }
}

const HTML_LINK = /<\s*a\s[^>]*href|\[url\s*=|\[\/url\]/i
const URL_LIKE = /\bhttps?:\/\/|\bwww\.[a-z0-9-]+\.[a-z]{2,}/i

/**
 * Readers of a literary site rarely post links. HTML/BBCode links are
 * classic SEO spam (reject); plain URLs go to moderation.
 */
export class LinkCheck implements SpamCheck {
  readonly name = 'links'

  check({ name, comment }: CommentSubmission): SpamCheckResult {
    const text = `${name}\n${comment}`
    if (HTML_LINK.test(text)) return { verdict: 'reject', reason: 'HTML/BBCode link' }
    if (URL_LIKE.test(text)) return { verdict: 'moderate', reason: 'contains URL' }
    return ALLOW
  }
}
