import { isAbsolute } from 'node:path'
import { z } from 'zod'

export const idSchema = z.string().uuid()

export const urlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'Only http/https links are supported')

export const absPathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((p) => isAbsolute(p), 'Path must be absolute')

/** yt-dlp format ids look like "137", "137+140", "hls-720p-1". No spaces or shell characters. */
export const formatIdSchema = z.string().regex(/^[A-Za-z0-9_.+\-]{1,80}$/)

export const formatSelectionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('auto') }),
  z.object({ type: z.literal('height'), height: z.number().int().min(100).max(8640) }),
  z.object({ type: z.literal('audio'), codec: z.enum(['best', 'm4a', 'mp3']) }),
  z.object({ type: z.literal('custom'), formatId: formatIdSchema })
])

export const startDownloadSchema = z.object({
  url: urlSchema,
  title: z.string().max(500),
  thumbnail: z.string().max(2048).optional(),
  uploader: z.string().max(300).optional(),
  selection: formatSelectionSchema,
  selectionLabel: z.string().max(120),
  outputDir: absPathSchema.optional()
})

export const settingsSchema = z.object({
  downloadDir: absPathSchema,
  maxConcurrent: z.number().int().min(1).max(8),
  speedLimitKBps: z.number().int().min(0).max(10_000_000),
  theme: z.enum(['system', 'dark', 'light']),
  checkFormats: z.boolean(),
  overwrite: z.boolean(),
  ytdlpChannel: z.enum(['stable', 'latest']),
  ffmpegChannel: z.enum(['stable', 'latest'])
})

export const engineNameSchema = z.enum(['yt-dlp', 'ffmpeg'])

export const settingsPatchSchema = settingsSchema.partial()

/** A single file or folder name (no separators, no reserved Windows characters). */
export const fileNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((n) => !/[\\/:*?"<>|]/.test(n) && n !== '.' && n !== '..', 'Invalid name')
