import { BaseAudioGenerator, type AudioGenerateParams, type GenerateResult } from '../base'
import { getProviderConfig } from '@/lib/api-config'

function trimOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function encodeAudioDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString('base64')}`
}

function looksLikeHexAudio(value: string): boolean {
  return value.length > 0 && value.length % 2 === 0 && /^[0-9a-f]+$/i.test(value)
}

function readJsonAudioValue(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''

  const root = payload as {
    audio?: unknown
    url?: unknown
    data?: {
      audio?: unknown
      url?: unknown
    }
  }

  return trimOrEmpty(root.data?.audio)
    || trimOrEmpty(root.data?.url)
    || trimOrEmpty(root.audio)
    || trimOrEmpty(root.url)
}

export class OpenAICompatibleAudioGenerator extends BaseAudioGenerator {
  private readonly providerId?: string

  constructor(providerId?: string) {
    super()
    this.providerId = providerId
  }

  protected async doGenerate(params: AudioGenerateParams): Promise<GenerateResult> {
    const providerId = this.providerId || trimOrEmpty(params.options?.provider) || 'openai-compatible'
    const modelId = trimOrEmpty(params.options?.modelId)
    const text = trimOrEmpty(params.text)
    const voice = trimOrEmpty(params.voice)
    if (!modelId) {
      throw new Error('OPENAI_COMPAT_AUDIO_MODEL_REQUIRED')
    }
    if (!text) {
      throw new Error('OPENAI_COMPAT_AUDIO_TEXT_REQUIRED')
    }

    const { apiKey, baseUrl } = await getProviderConfig(params.userId, providerId)
    if (!baseUrl) {
      throw new Error(`OPENAI_COMPAT_BASE_URL_REQUIRED: ${providerId}`)
    }

    const endpoint = `${baseUrl.replace(/\/+$/, '')}/audio/speech`
    const rate = typeof params.rate === 'number' && Number.isFinite(params.rate)
      ? Math.max(0.25, Math.min(4, params.rate))
      : undefined
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        input: text,
        ...(voice ? { voice } : {}),
        response_format: 'url',
        metadata: {
          audio_setting: {
            format: 'wav',
          },
        },
        ...(rate !== undefined ? { speed: rate } : {}),
      }),
    })
    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`OPENAI_COMPAT_AUDIO_FAILED(${response.status}): ${errorText}`)
    }

    const mimeType = trimOrEmpty(response.headers.get('content-type')).toLowerCase()
    if (mimeType.startsWith('audio/')) {
      const audioBuffer = Buffer.from(await response.arrayBuffer())
      return {
        success: true,
        audioUrl: encodeAudioDataUrl(audioBuffer, mimeType || 'audio/wav'),
      }
    }

    const rawBody = await response.text()
    let payload: unknown
    try {
      payload = rawBody ? JSON.parse(rawBody) : null
    } catch {
      throw new Error('OPENAI_COMPAT_AUDIO_RESPONSE_INVALID')
    }
    const audioValue = readJsonAudioValue(payload)
    if (!audioValue) {
      throw new Error('OPENAI_COMPAT_AUDIO_URL_MISSING')
    }

    if (audioValue.startsWith('http://') || audioValue.startsWith('https://') || audioValue.startsWith('data:')) {
      return {
        success: true,
        audioUrl: audioValue,
      }
    }

    if (looksLikeHexAudio(audioValue)) {
      return {
        success: true,
        audioUrl: encodeAudioDataUrl(Buffer.from(audioValue, 'hex'), 'audio/wav'),
      }
    }

    return {
      success: true,
      audioUrl: audioValue,
    }
  }
}
