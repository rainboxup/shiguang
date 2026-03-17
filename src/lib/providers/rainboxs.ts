import type {
  ModelCapabilities,
  UnifiedModelType,
} from '@/lib/model-config-contract'
import type {
  OpenAICompatMediaTemplate,
  TemplateBodyValue,
} from '@/lib/openai-compat-media-template'

export const RAINBOXS_PROVIDER_ID = 'openai-compatible:rainboxs'
export const RAINBOXS_PROVIDER_NAME = 'Rainboxs'
export const RAINBOXS_DEFAULT_BASE_URL = 'https://api.rainboxs.com/v1'

export interface RainboxsPresetModel {
  modelId: string
  name: string
  type: UnifiedModelType
}

interface RainboxsSoraAliasConfig {
  apiModelId: 'sora-2' | 'sora-2-pro'
  private: boolean
  durationOptions: number[]
}

const FEATURED_RAINBOXS_MODELS: readonly RainboxsPresetModel[] = [
  // LLM
  { modelId: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', type: 'llm' },
  { modelId: 'gpt-5', name: 'GPT-5', type: 'llm' },
  { modelId: 'gpt-4.1', name: 'GPT-4.1', type: 'llm' },
  { modelId: 'claude-opus-4-6', name: 'Claude Opus 4.6', type: 'llm' },
  { modelId: 'deepseek-v3.2-251201', name: 'deepseek-v3.2-251201', type: 'llm' },
  { modelId: 'deepseek-r1-250528', name: 'deepseek-r1-250528', type: 'llm' },
  { modelId: 'deepseek-chat', name: 'deepseek-chat', type: 'llm' },
  { modelId: 'grok-4.1-expert', name: 'grok-4.1-expert', type: 'llm' },
  { modelId: 'grok-4.1-thinking', name: 'grok-4.1-thinking', type: 'llm' },
  { modelId: 'grok-4.1-fast', name: 'grok-4.1-fast', type: 'llm' },
  { modelId: 'gemini-3-pro', name: 'gemini-3-pro', type: 'llm' },
  { modelId: 'gemini-3-pro-preview', name: 'gemini-3-pro-preview', type: 'llm' },
  { modelId: 'gemini-3.1-pro-preview', name: 'gemini-3.1-pro-preview', type: 'llm' },
  { modelId: 'gemini-3-flash-preview', name: 'gemini-3-flash-preview', type: 'llm' },

  // Image
  { modelId: 'gpt-image-1', name: 'GPT Image 1', type: 'image' },
  { modelId: 'gemini-3-pro-image-preview', name: 'gemini-3-pro-image-preview', type: 'image' },
  { modelId: 'gemini-3.1-flash-image-preview', name: 'gemini-3.1-flash-image-preview', type: 'image' },
  { modelId: 'gemini-2.5-flash-image', name: 'Gemini 2.5 Flash Image', type: 'image' },
  { modelId: 'nano-banana-2', name: 'nano-banana-2', type: 'image' },
  { modelId: 'nano-banana-2-2k', name: 'nano-banana-2-2k', type: 'image' },
  { modelId: 'nano-banana-2-4k', name: 'nano-banana-2-4k', type: 'image' },

  // Video
  { modelId: 'veo3.1-pro', name: 'veo3.1-pro', type: 'video' },
  { modelId: 'veo3.1', name: 'Veo 3.1', type: 'video' },
  { modelId: 'veo3', name: 'veo3', type: 'video' },
  { modelId: 'sora-2', name: 'Sora 2', type: 'video' },
  { modelId: 'sora-2-private', name: 'Sora 2 (Private)', type: 'video' },
  { modelId: 'sora-2-pro', name: 'Sora 2 Pro', type: 'video' },
  { modelId: 'sora-2-pro-private', name: 'Sora 2 Pro (Private)', type: 'video' },
  { modelId: 'Kling-3.0-Omni', name: 'Kling 3.0 Omni', type: 'video' },
  { modelId: 'Kling-3.0', name: 'Kling-3.0', type: 'video' },
  { modelId: 'Kling-2.1', name: 'Kling-2.1', type: 'video' },
  { modelId: 'Kling-2.6', name: 'Kling-2.6', type: 'video' },
  { modelId: 'Vidu-q2', name: 'Vidu Q2', type: 'video' },
  { modelId: 'Vidu-q2-pro', name: 'Vidu Q2 Pro', type: 'video' },
  { modelId: 'Vidu-q3-pro', name: 'Vidu Q3 Pro', type: 'video' },
  { modelId: 'Vidu-q3-turbo', name: 'Vidu Q3 Turbo', type: 'video' },
  { modelId: 'kling-3.0-omni-1080p-ref-audio', name: 'Kling 3.0 Omni 1080p Ref Audio', type: 'video' },
  { modelId: 'kling-3.0-omni-1080p-noref-audio', name: 'Kling 3.0 Omni 1080p NoRef Audio', type: 'video' },
  { modelId: 'kling-3.0-1080p-audio', name: 'Kling 3.0 1080p Audio', type: 'video' },
  { modelId: 'kling-2.6-audio-1080p', name: 'Kling 2.6 1080p Audio', type: 'video' },
  { modelId: 'kling-identify-face', name: 'Kling Lip Sync', type: 'lipsync' },
  { modelId: 'MiniMax-Hailuo-2.3', name: 'MiniMax-Hailuo-2.3', type: 'video' },
  { modelId: 'grok-imagine-1.0-video', name: 'grok-imagine-1.0-video', type: 'video' },

  // Audio
  { modelId: 'speech-2.8-turbo', name: 'Speech 2.8 Turbo', type: 'audio' },
  { modelId: 'speech-2.8-hd', name: 'Speech 2.8 HD', type: 'audio' },
  { modelId: 'speech-2.6-turbo', name: 'Speech 2.6 Turbo', type: 'audio' },
  { modelId: 'speech-2.6-hd', name: 'Speech 2.6 HD', type: 'audio' },
  { modelId: 'cosyvoice-v3.5-flash', name: 'CosyVoice v3.5 Flash', type: 'audio' },
  { modelId: 'cosyvoice-v3.5-plus', name: 'CosyVoice v3.5 Plus', type: 'audio' },
  { modelId: 'qwen-voice-design', name: 'Qwen Voice Design', type: 'audio' },
  { modelId: 'Voice Design', name: 'Voice Design', type: 'audio' },
  { modelId: 'Voice Cloning', name: 'Voice Cloning', type: 'audio' },
]

export const RAINBOXS_VOICE_DESIGN_MODEL_IDS = new Set([
  'qwen-voice-design',
  'Voice Design',
  'Voice Cloning',
])

const RAINBOXS_SORA_ALIAS_MAP: Readonly<Record<string, RainboxsSoraAliasConfig>> = {
  'sora-2': {
    apiModelId: 'sora-2',
    private: false,
    durationOptions: [15],
  },
  'sora-2-private': {
    apiModelId: 'sora-2',
    private: true,
    durationOptions: [15],
  },
  'sora-2-pro': {
    apiModelId: 'sora-2-pro',
    private: false,
    durationOptions: [15, 25],
  },
  'sora-2-pro-private': {
    apiModelId: 'sora-2-pro',
    private: true,
    durationOptions: [15, 25],
  },
}

const RAINBOXS_SORA_PORTRAIT_ASPECT_RATIOS = new Set(['9:16', '3:4', '2:3', '9:21'])
const RAINBOXS_SORA_LANDSCAPE_SIZE = '1280x720'
const RAINBOXS_SORA_PORTRAIT_SIZE = '720x1280'
const RAINBOXS_COMPOSITE_MODEL_AVAILABILITY_MAP: Readonly<Record<string, readonly string[]>> = {
  'kling-3.0-omni-1080p-ref-audio': ['Kling-3.0-Omni'],
  'kling-3.0-omni-1080p-noref-audio': ['Kling-3.0-Omni'],
  'kling-3.0-1080p-audio': ['Kling-3.0'],
  'kling-2.6-audio-1080p': ['Kling-2.6'],
  'kling-identify-face': ['Kling-2.1', 'Kling-2.6', 'Kling-3.0', 'Kling-3.0-Omni'],
}

function trimOrEmpty(value: string | undefined | null): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeSizeLike(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/^(\d+)\s*x\s*(\d+)$/i)
  if (!match) return trimmed
  const width = Number.parseInt(match[1], 10)
  const height = Number.parseInt(match[2], 10)
  if (!Number.isFinite(width) || !Number.isFinite(height)) return trimmed
  return width >= height ? RAINBOXS_SORA_LANDSCAPE_SIZE : RAINBOXS_SORA_PORTRAIT_SIZE
}

function resolveSizeFromAspectRatio(aspectRatio: string): string {
  return RAINBOXS_SORA_PORTRAIT_ASPECT_RATIOS.has(aspectRatio.trim())
    ? RAINBOXS_SORA_PORTRAIT_SIZE
    : RAINBOXS_SORA_LANDSCAPE_SIZE
}

function isRainboxsPresetModelAvailable(modelId: string, available: Set<string>): boolean {
  if (available.has(modelId)) return true

  const soraAlias = RAINBOXS_SORA_ALIAS_MAP[modelId]
  if (soraAlias) {
    return available.has(soraAlias.apiModelId)
  }

  const compositeAliases = RAINBOXS_COMPOSITE_MODEL_AVAILABILITY_MAP[modelId]
  if (compositeAliases?.some((candidate) => available.has(candidate))) {
    return true
  }

  return false
}

export function getRainboxsConfiguredApiKey(): string {
  return trimOrEmpty(process.env.RAINBOXS_API_KEY)
}

export function getRainboxsConfiguredBaseUrl(): string {
  const configured = trimOrEmpty(process.env.RAINBOXS_BASE_URL)
  return configured || RAINBOXS_DEFAULT_BASE_URL
}

export function hasRainboxsGlobalConfig(): boolean {
  return getRainboxsConfiguredApiKey().length > 0
}

export function buildRainboxsDefaultProvider() {
  if (!hasRainboxsGlobalConfig()) return null

  return {
    id: RAINBOXS_PROVIDER_ID,
    name: RAINBOXS_PROVIDER_NAME,
    baseUrl: getRainboxsConfiguredBaseUrl(),
    hidden: false,
    apiMode: 'openai-official' as const,
    gatewayRoute: 'openai-compat' as const,
  }
}

export function isRainboxsProvider(input: { id?: string; baseUrl?: string }): boolean {
  if (trimOrEmpty(input.id) === RAINBOXS_PROVIDER_ID) return true

  const baseUrl = trimOrEmpty(input.baseUrl)
  if (!baseUrl) return false

  try {
    const parsed = new URL(baseUrl)
    return parsed.hostname === 'api.rainboxs.com' || parsed.hostname.endsWith('.rainboxs.com')
  } catch {
    return baseUrl.includes('api.rainboxs.com')
  }
}

export function isRainboxsSoraVideoModel(modelId: string | undefined | null): boolean {
  const trimmed = trimOrEmpty(modelId)
  return Boolean(trimmed && RAINBOXS_SORA_ALIAS_MAP[trimmed])
}

function isRainboxsGatewayVideoModel(modelId: string | undefined | null): boolean {
  const trimmed = trimOrEmpty(modelId)
  return Boolean(trimmed) && !isRainboxsSoraVideoModel(trimmed)
}

function readStringOption(options: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = options[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return ''
}

function readNumberOption(options: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = options[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value.trim())
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }
  }
  return undefined
}

function readBooleanOption(options: Record<string, unknown>, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const value = options[key]
    if (typeof value === 'boolean') return value
    if (typeof value === 'string' && value.trim()) {
      const normalized = value.trim().toLowerCase()
      if (normalized === 'true' || normalized === 'enabled') return true
      if (normalized === 'false' || normalized === 'disabled') return false
    }
  }
  return undefined
}

function readStringArrayOption(options: Record<string, unknown>, ...keys: string[]): string[] {
  for (const key of keys) {
    const value = options[key]
    if (!Array.isArray(value)) continue
    const items = value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
    if (items.length > 0) return items
  }
  return []
}

function readTemplateBodyOption(options: Record<string, unknown>, ...keys: string[]): TemplateBodyValue | undefined {
  for (const key of keys) {
    const value = options[key]
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value
    }
    if (Array.isArray(value)) {
      return value as TemplateBodyValue
    }
    if (value && typeof value === 'object') {
      return value as TemplateBodyValue
    }
  }
  return undefined
}

function normalizeRainboxsResolution(rawValue: string): string {
  const trimmed = rawValue.trim()
  if (!trimmed) return ''
  const exact = trimmed.toUpperCase()
  if (/^\d{3,4}P$/.test(exact)) return exact
  if (/^\d{3,4}$/.test(exact)) return `${exact}P`
  return trimmed
}

function inferRainboxsResolutionFromModelId(modelId: string): string {
  const normalized = modelId.toLowerCase()
  if (normalized.includes('1080p')) return '1080P'
  if (normalized.includes('720p')) return '720P'
  if (normalized.includes('540p')) return '540P'
  if (normalized.includes('768p')) return '768P'
  if (normalized.includes('480p')) return '480P'
  return ''
}

function inferRainboxsAudioGeneration(modelId: string): 'Enabled' | 'Disabled' | undefined {
  const normalized = modelId.toLowerCase()
  if (normalized.includes('-audio')) return 'Enabled'
  if (normalized.includes('-mute')) return 'Disabled'
  return undefined
}

function shouldIncludeRainboxsReferenceImage(modelId: string): boolean {
  return !modelId.toLowerCase().includes('-noref-')
}

function buildRainboxsGatewayVideoRequest(input: {
  modelId: string
  prompt?: string
  imageUrl?: string
  options?: Record<string, unknown>
}): {
  modelId: string
  duration?: number
  size?: string
  requestBody: Record<string, TemplateBodyValue>
} {
  const options = input.options || {}
  const selectedModelId = trimOrEmpty(input.modelId)
  const prompt = trimOrEmpty(input.prompt)
  const size = readStringOption(options, 'size')
  const durationRaw = readNumberOption(options, 'duration', 'seconds')
  const duration = durationRaw !== undefined ? Math.max(1, Math.round(durationRaw)) : undefined

  const resolution = normalizeRainboxsResolution(
    readStringOption(options, 'resolution') || inferRainboxsResolutionFromModelId(selectedModelId),
  )
  const aspectRatio = readStringOption(options, 'aspectRatio', 'aspect_ratio')
  const audioGeneration = (() => {
    const explicit = readBooleanOption(options, 'generateAudio')
    if (explicit === true) return 'Enabled'
    if (explicit === false) return 'Disabled'
    const explicitMode = readStringOption(options, 'audio_generation')
    if (explicitMode === 'Enabled' || explicitMode === 'Disabled') return explicitMode
    return inferRainboxsAudioGeneration(selectedModelId)
  })()

  const outputConfig: Record<string, TemplateBodyValue> = {}
  if (duration !== undefined) outputConfig.duration = duration
  if (resolution) outputConfig.resolution = resolution
  if (aspectRatio) outputConfig.aspect_ratio = aspectRatio
  if (audioGeneration) outputConfig.audio_generation = audioGeneration

  const passthroughOutputConfig = [
    'storage_mode',
    'media_name',
    'class_id',
    'expire_time',
    'person_generation',
    'input_compliance_check',
    'output_compliance_check',
    'enhance_switch',
    'frame_interpolate',
    'logo_add',
  ] as const
  for (const key of passthroughOutputConfig) {
    const value = readTemplateBodyOption(options, key)
    if (value !== undefined && value !== '') {
      outputConfig[key] = value
    }
  }

  const metadata: Record<string, TemplateBodyValue> = {}
  const sceneType = readStringOption(options, 'sceneType', 'scene_type')
  if (sceneType) metadata.scene_type = sceneType
  const motionLevel = readStringOption(options, 'motionLevel', 'motion_level')
  if (motionLevel) metadata.motion_level = motionLevel
  const offpeak = readBooleanOption(options, 'offpeak')
  if (offpeak !== undefined) metadata.offpeak = offpeak
  const lastFrameUrl = readStringOption(options, 'lastFrameImageUrl', 'last_frame_url')
  if (lastFrameUrl) metadata.last_frame_url = lastFrameUrl
  const videoUrl = readStringOption(options, 'videoUrl', 'video_url')
  if (videoUrl) metadata.video_url = videoUrl
  const fileInfos = readTemplateBodyOption(options, 'fileInfos', 'file_infos')
  if (fileInfos !== undefined) metadata.file_infos = fileInfos
  if (Object.keys(outputConfig).length > 0) {
    metadata.output_config = outputConfig
  }

  const images = readStringArrayOption(options, 'images')
  const requestBody: Record<string, TemplateBodyValue> = {
    model: selectedModelId,
  }
  if (prompt) requestBody.prompt = prompt
  if (duration !== undefined) requestBody.seconds = String(duration)
  if (size) requestBody.size = size
  if (images.length > 0) {
    requestBody.images = images
  } else if (trimOrEmpty(input.imageUrl) && shouldIncludeRainboxsReferenceImage(selectedModelId)) {
    requestBody.image = trimOrEmpty(input.imageUrl)
  }
  if (Object.keys(metadata).length > 0) {
    requestBody.metadata = metadata
  }

  return {
    modelId: selectedModelId,
    duration,
    size: size || undefined,
    requestBody,
  }
}

export function buildRainboxsCompatMediaTemplate(
  type: 'image' | 'video',
  modelId?: string,
): OpenAICompatMediaTemplate | null {
  if (type !== 'video') {
    return null
  }

  if (isRainboxsGatewayVideoModel(modelId)) {
    return {
      version: 1,
      mediaType: 'video',
      mode: 'async',
      create: {
        method: 'POST',
        path: '/videos',
        contentType: 'application/json',
        bodyTemplate: '{{request_body}}',
      },
      status: {
        method: 'GET',
        path: '/videos/{{task_id}}',
      },
      content: {
        method: 'GET',
        path: '/videos/{{task_id}}/content',
      },
      response: {
        taskIdPath: '$.id',
        statusPath: '$.status',
        errorPath: '$.error.message',
      },
      polling: {
        intervalMs: 3000,
        timeoutMs: 600000,
        doneStates: ['completed', 'succeeded', 'finish'],
        failStates: ['failed', 'error', 'canceled', 'cancelled', 'aborted'],
      },
    }
  }

  if (!isRainboxsSoraVideoModel(modelId)) {
    return null
  }

  return {
    version: 1,
    mediaType: 'video',
    mode: 'async',
    create: {
      method: 'POST',
      path: '/videos',
      contentType: 'multipart/form-data',
      multipartFileFields: ['input_reference'],
      bodyTemplate: {
        model: '{{model}}',
        prompt: '{{prompt}}',
        input_reference: '{{image}}',
        seconds: '{{duration}}',
        size: '{{size}}',
        private: '{{private}}',
      },
    },
    status: {
      method: 'GET',
      path: '/videos/{{task_id}}',
    },
    content: {
      method: 'GET',
      path: '/videos/{{task_id}}/content',
    },
    response: {
      taskIdPath: '$.id',
      statusPath: '$.status',
      errorPath: '$.error.message',
    },
    polling: {
      intervalMs: 3000,
      timeoutMs: 600000,
      doneStates: ['completed', 'succeeded'],
      failStates: ['failed', 'error', 'canceled'],
    },
  }
}

export function buildRainboxsVideoCapabilities(modelId?: string): ModelCapabilities | undefined {
  const trimmed = trimOrEmpty(modelId)
  const config = trimmed ? RAINBOXS_SORA_ALIAS_MAP[trimmed] : undefined
  if (!config) return undefined

  return {
    video: {
      generationModeOptions: ['normal'],
      durationOptions: config.durationOptions,
      firstlastframe: false,
      supportGenerateAudio: false,
    },
  }
}

export function normalizeRainboxsVideoRequest(input: {
  modelId?: string
  prompt?: string
  imageUrl?: string
  options?: Record<string, unknown>
}): {
  modelId: string
  duration?: number
  size?: string
  private?: boolean
  requestBody?: Record<string, TemplateBodyValue>
} | null {
  const modelId = trimOrEmpty(input.modelId)
  const config = modelId ? RAINBOXS_SORA_ALIAS_MAP[modelId] : undefined
  if (!config) {
    if (!isRainboxsGatewayVideoModel(modelId)) return null
    return buildRainboxsGatewayVideoRequest({
      modelId,
      prompt: input.prompt,
      imageUrl: input.imageUrl,
      options: input.options,
    })
  }

  const options = input.options || {}
  const rawDuration = options.duration
  let duration = config.durationOptions[0]
  if (typeof rawDuration === 'number' && Number.isFinite(rawDuration)) {
    duration = Math.round(rawDuration)
  } else if (typeof rawDuration === 'string' && rawDuration.trim()) {
    const parsed = Number.parseInt(rawDuration.trim(), 10)
    if (Number.isFinite(parsed)) {
      duration = parsed
    }
  }
  if (!config.durationOptions.includes(duration)) {
    throw new Error(`RAINBOXS_SORA_DURATION_UNSUPPORTED: ${modelId}:${duration}`)
  }

  let size = ''
  if (typeof options.size === 'string' && options.size.trim()) {
    size = normalizeSizeLike(options.size)
  } else if (typeof options.aspectRatio === 'string' && options.aspectRatio.trim()) {
    size = resolveSizeFromAspectRatio(options.aspectRatio)
  } else if (typeof options.resolution === 'string' && options.resolution.trim()) {
    size = normalizeSizeLike(options.resolution)
  }
  if (!size) {
    size = RAINBOXS_SORA_PORTRAIT_SIZE
  }

  return {
    modelId: config.apiModelId,
    duration,
    size,
    private: config.private,
  }
}

function buildModelsEndpoint(baseUrl?: string): string {
  const resolvedBaseUrl = trimOrEmpty(baseUrl) || RAINBOXS_DEFAULT_BASE_URL

  try {
    const parsed = new URL(resolvedBaseUrl)
    const trimmedPath = parsed.pathname.replace(/\/+$/, '')
    parsed.pathname = trimmedPath.endsWith('/v1') ? `${trimmedPath}/models` : `${trimmedPath || ''}/v1/models`
    return parsed.toString()
  } catch {
    const normalized = resolvedBaseUrl.replace(/\/+$/, '')
    return normalized.endsWith('/v1')
      ? `${normalized}/models`
      : `${normalized}/v1/models`
  }
}

export async function resolveRainboxsFeaturedModels(
  input: {
    apiKey: string
    baseUrl?: string
  },
): Promise<readonly RainboxsPresetModel[]> {
  const apiKey = trimOrEmpty(input.apiKey)
  if (!apiKey) return FEATURED_RAINBOXS_MODELS

  try {
    const response = await fetch(buildModelsEndpoint(input.baseUrl), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      return FEATURED_RAINBOXS_MODELS
    }

    const payload = await response.json().catch(() => ({})) as {
      data?: Array<{ id?: unknown }>
    }
    const available = new Set(
      Array.isArray(payload.data)
        ? payload.data
          .map((item) => (typeof item?.id === 'string' ? item.id.trim() : ''))
          .filter(Boolean)
        : [],
    )

    if (available.size === 0) return FEATURED_RAINBOXS_MODELS

    return FEATURED_RAINBOXS_MODELS.filter((model) => isRainboxsPresetModelAvailable(model.modelId, available))
  } catch {
    return FEATURED_RAINBOXS_MODELS
  }
}
