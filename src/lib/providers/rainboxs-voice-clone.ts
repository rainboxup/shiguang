import { generateUniqueKey, uploadObject } from '@/lib/storage'

export interface RainboxsVoiceCloneInput {
  apiKey: string
  baseUrl: string
  modelId: string
  sourceFile: File
  promptFile?: File | null
  promptText?: string | null
  previewText?: string | null
  languageBoost?: string | null
  needNoiseReduction?: boolean
  needVolumeNormalization?: boolean
  aigcWatermark?: boolean
  userId: string
  voiceId?: string
  voiceName?: string
}

export interface RainboxsVoiceCloneResult {
  voiceId: string
  previewAudioStorageKey: string
  demoAudioUrl: string
}

interface RainboxsUploadResponse {
  file?: {
    file_id?: number
  }
  base_resp?: {
    status_code?: number
    status_msg?: string
  }
}

interface RainboxsVoiceCloneResponse {
  demo_audio?: string
  base_resp?: {
    status_code?: number
    status_msg?: string
  }
}

function trimOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function buildEndpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}${path}`
}

function assertSuccessStatus(
  payload: { base_resp?: { status_code?: number; status_msg?: string } },
  errorPrefix: string,
) {
  const statusCode = payload.base_resp?.status_code
  const statusMsg = trimOrEmpty(payload.base_resp?.status_msg)
  if (statusCode === 0) return
  throw new Error(`${errorPrefix}(${statusCode ?? -1}): ${statusMsg || 'unknown error'}`)
}

function inferAudioExtension(contentType: string, audioUrl: string): string {
  const normalizedType = contentType.toLowerCase()
  if (normalizedType.includes('wav')) return 'wav'
  if (normalizedType.includes('mpeg') || normalizedType.includes('mp3')) return 'mp3'
  if (normalizedType.includes('m4a') || normalizedType.includes('mp4')) return 'm4a'
  if (normalizedType.includes('ogg')) return 'ogg'
  const urlMatch = audioUrl.match(/\.([a-z0-9]{2,5})(?:\?|$)/i)
  return urlMatch?.[1]?.toLowerCase() || 'wav'
}

function buildVoiceId(input: { voiceId?: string; voiceName?: string }): string {
  const explicit = trimOrEmpty(input.voiceId)
  if (explicit) return explicit

  const slug = trimOrEmpty(input.voiceName)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
  const safeSlug = slug || 'voice'
  return `v_${safeSlug}_${Date.now().toString(36)}`.slice(0, 64).replace(/[-_]$/, '0')
}

async function uploadRainboxsVoiceFile(params: {
  apiKey: string
  baseUrl: string
  file: File
  purpose: 'voice_clone' | 'prompt_audio'
}): Promise<number> {
  const formData = new FormData()
  formData.append('model', 'voice_clone_upload')
  formData.append('purpose', params.purpose)
  formData.append('file', params.file)

  const response = await fetch(buildEndpoint(params.baseUrl, '/files/upload'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: formData,
  })

  if (!response.ok) {
    throw new Error(`RAINBOXS_FILE_UPLOAD_HTTP_FAILED(${response.status})`)
  }

  const payload = await response.json() as RainboxsUploadResponse
  assertSuccessStatus(payload, 'RAINBOXS_FILE_UPLOAD_FAILED')

  const fileId = payload.file?.file_id
  if (typeof fileId !== 'number' || !Number.isFinite(fileId)) {
    throw new Error('RAINBOXS_FILE_UPLOAD_INVALID_RESPONSE: missing file_id')
  }

  return fileId
}

export async function cloneRainboxsVoiceFromUpload(
  input: RainboxsVoiceCloneInput,
): Promise<RainboxsVoiceCloneResult> {
  const sourceFileId = await uploadRainboxsVoiceFile({
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    file: input.sourceFile,
    purpose: 'voice_clone',
  })

  let promptAudioFileId: number | undefined
  const promptText = trimOrEmpty(input.promptText)
  if (input.promptFile) {
    promptAudioFileId = await uploadRainboxsVoiceFile({
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
      file: input.promptFile,
      purpose: 'prompt_audio',
    })
  }

  const resolvedVoiceId = buildVoiceId({
    voiceId: input.voiceId,
    voiceName: input.voiceName,
  })

  const requestBody: Record<string, unknown> = {
    model: trimOrEmpty(input.modelId) || 'speech-2.8-turbo',
    file_id: sourceFileId,
    voice_id: resolvedVoiceId,
    language_boost: trimOrEmpty(input.languageBoost) || 'auto',
  }

  const previewText = trimOrEmpty(input.previewText)
  if (previewText) {
    requestBody.text = previewText
  }
  if (promptAudioFileId !== undefined && promptText) {
    requestBody.clone_prompt = {
      prompt_audio: promptAudioFileId,
      prompt_text: promptText,
    }
  }
  if (typeof input.needNoiseReduction === 'boolean') {
    requestBody.need_noise_reduction = input.needNoiseReduction
  }
  if (typeof input.needVolumeNormalization === 'boolean') {
    requestBody.need_volume_normalization = input.needVolumeNormalization
  }
  if (typeof input.aigcWatermark === 'boolean') {
    requestBody.aigc_watermark = input.aigcWatermark
  }

  const cloneResponse = await fetch(buildEndpoint(input.baseUrl, '/voice_clone'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  })

  if (!cloneResponse.ok) {
    throw new Error(`RAINBOXS_VOICE_CLONE_HTTP_FAILED(${cloneResponse.status})`)
  }

  const clonePayload = await cloneResponse.json() as RainboxsVoiceCloneResponse
  assertSuccessStatus(clonePayload, 'RAINBOXS_VOICE_CLONE_FAILED')

  const demoAudioUrl = trimOrEmpty(clonePayload.demo_audio)
  if (!demoAudioUrl) {
    throw new Error('RAINBOXS_VOICE_CLONE_INVALID_RESPONSE: missing demo_audio')
  }

  const previewResponse = await fetch(demoAudioUrl)
  if (!previewResponse.ok) {
    throw new Error(`RAINBOXS_VOICE_CLONE_PREVIEW_DOWNLOAD_FAILED(${previewResponse.status})`)
  }

  const contentType = trimOrEmpty(previewResponse.headers.get('content-type')) || 'audio/wav'
  const previewBuffer = Buffer.from(await previewResponse.arrayBuffer())
  const storageKey = generateUniqueKey(
    `voices/${input.userId}/rainboxs-clone`,
    inferAudioExtension(contentType, demoAudioUrl),
  )
  const previewAudioStorageKey = await uploadObject(previewBuffer, storageKey, 1, contentType)

  return {
    voiceId: resolvedVoiceId,
    previewAudioStorageKey,
    demoAudioUrl,
  }
}
