import type { CollectionConfig } from 'payload'

import {
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'
import path from 'path'
import { fileURLToPath } from 'url'

import { anyone } from '../access/anyone'
import { authenticated } from '../access/authenticated'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    create: authenticated,
    delete: authenticated,
    read: anyone,
    update: authenticated,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      //required: true,
    },
    {
      name: 'caption',
      type: 'richText',
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()]
        },
      }),
    },
  ],
  upload: {
    // R2 storage configured in payload.config.ts - no local staticDir needed
    // staticDir is omitted when using external storage (R2)
    // Load admin thumbnails straight from the public R2 bucket. With the plain
    // 'thumbnail' size name, Payload serves each one through /api/media/file/…,
    // so opening the media picker started ~60 serverless functions at once, each
    // holding a database connection. That flood timed out post saves (504s) and
    // made uploads look broken.
    adminThumbnail: ({ doc }) => {
      const sizes = doc.sizes as { thumbnail?: { filename?: string | null } } | undefined
      const filename = sizes?.thumbnail?.filename || (doc.filename as string | undefined)
      if (!filename) return null
      const encoded = encodeURIComponent(filename)
      return process.env.R2_PUBLIC_URL
        ? `${process.env.R2_PUBLIC_URL}/${encoded}`
        : `/api/media/file/${encoded}`
    },
    focalPoint: true,
    crop: true, // Enable cropping in admin panel
    // Enhanced image optimization settings
    formatOptions: {
      format: 'webp', // Use WebP for better compression
      options: {
        quality: 85, // Good balance between quality and file size
      },
    },
    imageSizes: [
      {
        name: 'thumbnail',
        width: 300,
        height: 300,
        crop: 'centre',
        formatOptions: {
          format: 'webp',
          options: {
            quality: 80,
          },
        },
      },
      {
        name: 'medium',
        width: 900,
        withoutEnlargement: true,
        formatOptions: {
          format: 'webp',
          options: {
            quality: 85,
          },
        },
      },
      {
        name: 'large',
        width: 1400,
        withoutEnlargement: true,
        formatOptions: {
          format: 'webp',
          options: {
            quality: 90,
          },
        },
      },
      {
        name: 'og',
        width: 1200,
        height: 630,
        crop: 'centre',
        formatOptions: {
          format: 'jpeg',
          options: {
            quality: 90,
          },
        },
      },
    ],
  },
}
