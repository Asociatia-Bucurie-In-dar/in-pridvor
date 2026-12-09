'use client'

import { useState, useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'

interface CommentFormData {
  name: string
  email: string
  comment: string
  rememberMe: boolean
  /** Honeypot, hidden from humans. */
  website: string
}

interface CommentFormProps {
  postId: string
  parentId?: string | null
  parentAuthor?: string
  onCommentSubmitted?: () => void
  onCancel?: () => void
}

const STORAGE_KEY = 'commentUserInfo'

export function CommentForm({
  postId,
  parentId,
  parentAuthor,
  onCommentSubmitted,
  onCancel,
}: CommentFormProps) {
  const t = useTranslations('Comments')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
    watch,
  } = useForm<CommentFormData>({
    defaultValues: {
      name: '',
      email: '',
      comment: '',
      rememberMe: false,
      website: '',
    },
  })

  // When the form became usable; humans take longer than a few seconds.
  const startedAtRef = useRef(Date.now())

  const rememberMe = watch('rememberMe')

  // Load saved user info from localStorage on mount
  useEffect(() => {
    try {
      const savedInfo = localStorage.getItem(STORAGE_KEY)
      if (savedInfo) {
        const { name, email } = JSON.parse(savedInfo)
        setValue('name', name)
        setValue('email', email)
        setValue('rememberMe', true)
      }
    } catch (error) {
      console.error('Error loading saved user info:', error)
    }
  }, [setValue])

  const onSubmit = async (data: CommentFormData) => {
    setIsSubmitting(true)
    setSubmitStatus('idle')
    setErrorMessage('')

    try {
      // Save or clear user info based on checkbox
      if (data.rememberMe) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            name: data.name,
            email: data.email,
          }),
        )
      } else {
        localStorage.removeItem(STORAGE_KEY)
      }

      // Submit comment to API
      const response = await fetch('/api/comments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          comment: data.comment,
          post: postId,
          website: data.website,
          startedAt: startedAtRef.current,
          ...(parentId && { parent: parentId }),
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.message || 'Failed to submit comment')
      }

      setSubmitStatus('success')

      // Reset only the comment field
      setValue('comment', '')
      startedAtRef.current = Date.now()

      // Notify parent component
      if (onCommentSubmitted) {
        onCommentSubmitted()
      } else {
        // For top-level comments, clear success message after 5 seconds
        setTimeout(() => {
          setSubmitStatus('idle')
        }, 5000)
      }
    } catch (error) {
      console.error('Error submitting comment:', error)
      setSubmitStatus('error')
      setErrorMessage(
        error instanceof Error ? error.message : t('errorGeneral'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 transition-all duration-200 hover:shadow-md">
      {parentAuthor ? (
        <div className="mb-4">
          <h3 className="text-xl font-semibold mb-2 font-playfair text-gray-900">
            {t('replyTo')} {parentAuthor}
          </h3>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-sm text-gray-500 hover:text-gray-700 underline"
            >
              {t('cancel')}
            </button>
          )}
        </div>
      ) : (
        <h3 className="text-2xl font-semibold mb-6 font-playfair text-gray-900">
          {t('leaveComment')}
        </h3>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Honeypot: off-screen, skipped by keyboard and screen readers */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="website">Website</label>
          <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <Label htmlFor="name" className="text-gray-700 font-medium mb-2 block">
              {t('name')}
            </Label>
            <Input
              id="name"
              type="text"
              {...register('name', {
                required: t('errorNameRequired'),
                maxLength: {
                  value: 100,
                  message: t('errorNameLength'),
                },
              })}
              className={errors.name ? 'border-red-500' : 'border-gray-300 focus:border-gray-400'}
              placeholder={t('namePlaceholder')}
            />
            {errors.name && <p className="text-red-500 text-sm mt-1.5">{errors.name.message}</p>}
          </div>

          <div>
            <Label htmlFor="email" className="text-gray-700 font-medium mb-2 block">
              {t('email')}
            </Label>
            <Input
              id="email"
              type="email"
              {...register('email', {
                required: t('errorEmailRequired'),
                pattern: {
                  value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                  message: t('errorEmailInvalid'),
                },
              })}
              className={errors.email ? 'border-red-500' : 'border-gray-300 focus:border-gray-400'}
              placeholder={t('emailPlaceholder')}
            />
            {errors.email && <p className="text-red-500 text-sm mt-1.5">{errors.email.message}</p>}
          </div>
        </div>

        <div>
          <Label htmlFor="comment" className="text-gray-700 font-medium mb-2 block">
            {t('comment')}
          </Label>
          <Textarea
            id="comment"
            rows={5}
            {...register('comment', {
              required: t('errorCommentRequired'),
              maxLength: {
                value: 3000,
                message: t('errorCommentLength'),
              },
            })}
            className={errors.comment ? 'border-red-500' : 'border-gray-300 focus:border-gray-400'}
            placeholder={t('commentPlaceholder')}
          />
          {errors.comment && (
            <p className="text-red-500 text-sm mt-1.5">{errors.comment.message}</p>
          )}
        </div>

        <div className="flex items-center space-x-2 py-2">
          <Checkbox
            id="rememberMe"
            checked={rememberMe}
            onCheckedChange={(checked) => setValue('rememberMe', checked as boolean)}
          />
          <Label htmlFor="rememberMe" className="text-sm font-normal cursor-pointer text-gray-600">
            {t('rememberMe')}
          </Label>
        </div>

        {submitStatus === 'success' && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
            <p className="text-green-800 font-medium">
              {t('success')}
            </p>
          </div>
        )}

        {submitStatus === 'error' && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-red-800 font-medium">✕ {errorMessage}</p>
          </div>
        )}

        <div className="pt-2">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full md:w-auto bg-gray-900 hover:bg-gray-800 text-white px-8 py-2.5 rounded-lg font-medium transition-colors duration-200"
          >
            {isSubmitting ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
