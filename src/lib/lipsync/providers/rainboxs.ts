import { getProviderConfig } from '@/lib/api-config'
import { RAINBOXS_DEFAULT_BASE_URL } from '@/lib/providers/rainboxs'
import type { LipSyncParams, LipSyncResult, LipSyncSubmitContext } from '@/lib/lipsync/types'

interface RainboxsLipSyncSubmitResponse {
  id?: string
  status?: string
  error?: {
    message?: string
  }
}

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function encodeProviderToken(providerId: string): string {
  return Buffer.from(providerId, 'utf8').toString('base64url')
}

function toAbsoluteHttpUrl(rawUrl: string): string {
  const normalized = readTrimmedString(rawUrl)
  if (!normalized) return ''
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return normalized
  }
  if (normalized.startsWith('/')) {
    const baseUrl = (process.env.NEXTAUTH_URL || 'http://localhost:3000').trim()
    const trimmedBase = baseUrl.replace(/\/+$/, '')
    return `${trimmedBase}${normalized}`
  }
  return normalized
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host.endsWith('.local')
  ) {
    return true
  }

  const parts = host.split('.')
  if (parts.length !== 4) return false
  const octets = parts.map((part) => Number.parseInt(part, 10))
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false

  const [a, b] = octets
  if (a === 10) return true
  if (a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  return false
}

function normalizeProviderPullUrl(inputUrl: string, field: 'video_url' | 'audio_url'): string {
  const absoluteUrl = toAbsoluteHttpUrl(inputUrl)
  if (!absoluteUrl.startsWith('http://') && !absoluteUrl.startsWith('https://')) {
    throw new Error(`LIPSYNC_INPUT_URL_INVALID: ${field}`)
  }

  let parsed: URL
  try {
    parsed = new URL(absoluteUrl)
  } catch {
    throw new Error(`LIPSYNC_INPUT_URL_INVALID: ${field}`)
  }

  if (isPrivateHost(parsed.hostname)) {
    throw new Error(`LIPSYNC_INPUT_URL_NOT_PUBLIC: ${field}`)
  }

  return absoluteUrl
}

function resolveLipSyncSeconds(params: LipSyncParams): number {
  const fromAudio = typeof params.audioDurationMs === 'number' && Number.isFinite(params.audioDurationMs)
    ? params.audioDurationMs
    : null
  const fromVideo = typeof params.videoDurationMs === 'number' && Number.isFinite(params.videoDurationMs)
    ? params.videoDurationMs
    : null
  const durationMs = fromAudio ?? fromVideo ?? 5000
  return Math.max(1, Math.ceil(durationMs / 1000))
}

function joinBaseUrl(baseUrl: string | undefined, path: string): string {
  const normalizedBase = readTrimmedString(baseUrl) || RAINBOXS_DEFAULT_BASE_URL
  return `${normalizedBase.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

export async function submitRainboxsLipSync(
  params: LipSyncParams,
  context: LipSyncSubmitContext,
): Promise<LipSyncResult> {
  const videoUrl = normalizeProviderPullUrl(params.videoUrl, 'video_url')
  const audioUrl = normalizeProviderPullUrl(params.audioUrl, 'audio_url')
  const seconds = resolveLipSyncSeconds(params)
  const { apiKey, baseUrl } = await getProviderConfig(context.userId, context.providerId)
  const endpoint = joinBaseUrl(baseUrl, '/videos')

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: context.modelId,
      prompt: '人物口型与音频同步',
      seconds: String(seconds),
      metadata: {
        scene_type: 'lip_sync',
        video_url: videoUrl,
        file_infos: [
          {
            type: 'Url',
            category: 'Video',
            url: videoUrl,
            reference_type: 'feature',
          },
          {
            type: 'Url',
            category: 'Audio',
            url: audioUrl,
          },
        ],
      },
    }),
  })

  const raw = await response.text()
  let data: RainboxsLipSyncSubmitResponse = {}
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object') {
        data = parsed as RainboxsLipSyncSubmitResponse
      }
    } catch {
      // Keep raw text fallback below.
    }
  }

  if (!response.ok) {
    const errorMessage = readTrimmedString(data.error?.message) || raw || `status ${response.status}`
    throw new Error(`RAINBOXS_LIPSYNC_SUBMIT_FAILED(${response.status}): ${errorMessage}`)
  }

  const taskId = readTrimmedString(data.id)
  if (!taskId) {
    throw new Error('RAINBOXS_LIPSYNC_TASK_ID_MISSING')
  }

  return {
    requestId: taskId,
    externalId: `OPENAI:VIDEO:${encodeProviderToken(context.providerId)}:${taskId}`,
    async: true,
  }
}
