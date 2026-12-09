import { describe, it, expect } from 'vitest'
import { defaultCommentGuard } from './commentGuard'
import type { CommentSubmission } from './types'

const NOW = 1_000_000
const human = (over: Partial<CommentSubmission> = {}): CommentSubmission => ({
  name: 'Alexandra',
  email: 'alexandra@example.ro',
  comment: 'Mulțumesc pentru articol! Există și ca e-book?',
  website: '',
  startedAt: NOW - 60_000,
  ...over,
})

describe('defaultCommentGuard', () => {
  it('allows a normal comment', () => {
    expect(defaultCommentGuard.evaluate(human(), NOW).verdict).toBe('allow')
  })

  it('rejects when the honeypot is filled', () => {
    expect(defaultCommentGuard.evaluate(human({ website: 'http://x.com' }), NOW).verdict).toBe('reject')
  })

  it('rejects submissions faster than 3s', () => {
    expect(defaultCommentGuard.evaluate(human({ startedAt: NOW - 500 }), NOW).verdict).toBe('reject')
  })

  it('moderates when the form timestamp is missing or in the future', () => {
    expect(defaultCommentGuard.evaluate(human({ startedAt: undefined }), NOW).verdict).toBe('moderate')
    expect(defaultCommentGuard.evaluate(human({ startedAt: NOW + 10 }), NOW).verdict).toBe('moderate')
  })

  it('rejects the HTML-link SEO spam from 9 Dec 2026', () => {
    const spam = human({
      name: 'Bachelor of Software Engineering',
      comment:
        'How does her new novel create the feeling of a “second life” for <a href="https://bse.telkomuniversity.ac.id/apa-itu-internet/">readers</a>?',
    })
    const result = defaultCommentGuard.evaluate(spam, NOW)
    expect(result.verdict).toBe('reject')
    expect(result.check).toBe('links')
  })

  it('moderates plain URLs', () => {
    expect(defaultCommentGuard.evaluate(human({ comment: 'vezi www.exemplu.ro' }), NOW).verdict).toBe('moderate')
    expect(defaultCommentGuard.evaluate(human({ comment: 'https://exemplu.ro' }), NOW).verdict).toBe('moderate')
  })
})
