type VoiceSource = 'character' | 'speaker'

export type SupportedAudioProviderKey = 'fal' | 'bailian' | 'openai-compatible'

export interface CharacterVoiceFields {
  customVoiceUrl?: string | null
  voiceId?: string | null
  voiceProvider?: string | null
}

export interface RawSpeakerVoiceEntry {
  provider?: string | null
  providerId?: string | null
  voiceType?: string | null
  audioUrl?: string | null
  voiceId?: string | null
  previewAudioUrl?: string | null
}

export type FalSpeakerVoiceEntry = {
  provider: 'fal'
  providerId?: string
  voiceType: string
  audioUrl: string
}

export type BailianSpeakerVoiceEntry = {
  provider: 'bailian'
  providerId?: string
  voiceType: string
  voiceId: string
  previewAudioUrl?: string
}

export type OpenAICompatibleSpeakerVoiceEntry = {
  provider: 'openai-compatible'
  providerId?: string
  voiceType: string
  voiceId: string
  previewAudioUrl?: string
}

export type SpeakerVoiceEntry = FalSpeakerVoiceEntry | BailianSpeakerVoiceEntry | OpenAICompatibleSpeakerVoiceEntry
export type SpeakerVoiceMap = Record<string, SpeakerVoiceEntry>

export type FalVoiceGenerationBinding = {
  provider: 'fal'
  source: VoiceSource
  referenceAudioUrl: string
  providerId?: string
}

export type BailianVoiceGenerationBinding = {
  provider: 'bailian'
  source: VoiceSource
  voiceId: string
  providerId?: string
}

export type OpenAICompatibleVoiceGenerationBinding = {
  provider: 'openai-compatible'
  source: VoiceSource
  voiceId: string
  providerId?: string
}

export type VoiceGenerationBinding =
  | FalVoiceGenerationBinding
  | BailianVoiceGenerationBinding
  | OpenAICompatibleVoiceGenerationBinding

export type SpeakerVoicePatch =
  | {
    provider: 'fal'
    providerId?: string
    voiceType?: string
    audioUrl: string
  }
  | {
    provider: 'bailian'
    providerId?: string
    voiceType?: string
    voiceId: string
    previewAudioUrl?: string
  }
  | {
    provider: 'openai-compatible'
    providerId?: string
    voiceType?: string
    voiceId: string
    previewAudioUrl?: string
  }

function readTrimmedString(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const value = input.trim()
  return value.length > 0 ? value : null
}

function extractProviderKey(providerId: string): string {
  const delimiter = providerId.indexOf(':')
  return delimiter === -1 ? providerId : providerId.slice(0, delimiter)
}

function inferLegacyManagedProvider(voiceType: string): 'bailian' | 'openai-compatible' {
  if (voiceType === 'rainboxs-designed') {
    return 'openai-compatible'
  }
  return 'bailian'
}

function normalizeProviderId(value: unknown): string | null {
  return readTrimmedString(value)
}

function normalizeRawSpeakerVoiceEntry(raw: unknown, speaker: string): SpeakerVoiceEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`SPEAKER_VOICE_ENTRY_INVALID: ${speaker}`)
  }

  const entry = raw as RawSpeakerVoiceEntry
  const providerField = normalizeProviderId(entry.provider)
  const providerIdField = normalizeProviderId(entry.providerId)
  if (providerField && providerIdField) {
    const providerKeyFromField = normalizeProviderKey(extractProviderKey(providerField).toLowerCase())
    const providerKeyFromId = normalizeProviderKey(extractProviderKey(providerIdField).toLowerCase())
    if (providerKeyFromField && providerKeyFromId && providerKeyFromField !== providerKeyFromId) {
      throw new Error(`SPEAKER_VOICE_ENTRY_PROVIDER_MISMATCH: ${speaker}`)
    }
  }
  const explicitProviderId = providerIdField || providerField
  const explicitProviderKey = explicitProviderId
    ? normalizeProviderKey(extractProviderKey(explicitProviderId).toLowerCase())
    : null
  const voiceType = readTrimmedString(entry.voiceType) ?? 'uploaded'
  const audioUrl = readTrimmedString(entry.audioUrl)
  const voiceId = readTrimmedString(entry.voiceId)
  const previewAudioUrl = readTrimmedString(entry.previewAudioUrl)

  if (explicitProviderKey === 'fal') {
    if (!audioUrl) {
      throw new Error(`SPEAKER_VOICE_ENTRY_INVALID_FAL_AUDIO: ${speaker}`)
    }
    return {
      provider: 'fal',
      ...(explicitProviderId ? { providerId: explicitProviderId } : {}),
      voiceType,
      audioUrl,
    }
  }

  if (explicitProviderKey === 'bailian') {
    if (!voiceId) {
      throw new Error(`SPEAKER_VOICE_ENTRY_INVALID_BAILIAN_VOICE_ID: ${speaker}`)
    }
    const preview = previewAudioUrl || audioUrl
    return {
      provider: 'bailian',
      ...(explicitProviderId ? { providerId: explicitProviderId } : {}),
      voiceType,
      voiceId,
      ...(preview ? { previewAudioUrl: preview } : {}),
    }
  }

  if (explicitProviderKey === 'openai-compatible') {
    if (!voiceId) {
      throw new Error(`SPEAKER_VOICE_ENTRY_INVALID_OPENAI_COMPAT_VOICE_ID: ${speaker}`)
    }
    const preview = previewAudioUrl || audioUrl
    return {
      provider: 'openai-compatible',
      ...(explicitProviderId ? { providerId: explicitProviderId } : {}),
      voiceType,
      voiceId,
      ...(preview ? { previewAudioUrl: preview } : {}),
    }
  }

  if (explicitProviderId) {
    throw new Error(`SPEAKER_VOICE_ENTRY_INVALID_PROVIDER: ${speaker}`)
  }

  if (voiceId) {
    const preview = previewAudioUrl || audioUrl
    const inferredProvider = inferLegacyManagedProvider(voiceType)
    return {
      provider: inferredProvider,
      voiceType,
      voiceId,
      ...(preview ? { previewAudioUrl: preview } : {}),
    }
  }

  if (audioUrl) {
    return {
      provider: 'fal',
      voiceType,
      audioUrl,
    }
  }

  throw new Error(`SPEAKER_VOICE_ENTRY_MISSING_BINDING: ${speaker}`)
}

export function parseSpeakerVoiceMap(raw: string | null | undefined): SpeakerVoiceMap {
  if (!raw) return {}

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('SPEAKER_VOICES_INVALID_JSON')
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('SPEAKER_VOICES_INVALID_SHAPE')
  }

  const record = parsed as Record<string, unknown>
  const result: SpeakerVoiceMap = {}
  for (const [speaker, value] of Object.entries(record)) {
    if (!speaker.trim()) {
      throw new Error('SPEAKER_VOICES_INVALID_SPEAKER')
    }
    result[speaker] = normalizeRawSpeakerVoiceEntry(value, speaker)
  }
  return result
}

function normalizeProviderKey(providerKey: string): SupportedAudioProviderKey | null {
  if (providerKey === 'fal' || providerKey === 'bailian' || providerKey === 'openai-compatible') {
    return providerKey
  }
  return null
}

function normalizeCharacterProvider(value: unknown): SupportedAudioProviderKey | null {
  const raw = readTrimmedString(value)
  if (!raw) return null
  return normalizeProviderKey(extractProviderKey(raw).toLowerCase())
}

function isProviderIdCompatible(params: {
  targetProviderKey: SupportedAudioProviderKey
  targetProviderId: string | null
  bindingProviderId: string | null
}): boolean {
  const targetProviderId = normalizeProviderId(params.targetProviderId)
  const bindingProviderId = normalizeProviderId(params.bindingProviderId)
  if (!targetProviderId || !bindingProviderId) return true

  const normalizedTarget = targetProviderId.toLowerCase()
  const normalizedBinding = bindingProviderId.toLowerCase()
  if (normalizedTarget === normalizedBinding) return true

  const targetProviderKey = extractProviderKey(normalizedTarget)
  const bindingProviderKey = extractProviderKey(normalizedBinding)
  if (targetProviderKey !== params.targetProviderKey || bindingProviderKey !== params.targetProviderKey) {
    return false
  }
  if (normalizedTarget === params.targetProviderKey || normalizedBinding === params.targetProviderKey) {
    return true
  }

  return false
}

function toFalBinding(
  source: VoiceSource,
  referenceAudioUrl: string | null,
  providerId?: string | null,
): FalVoiceGenerationBinding | null {
  if (!referenceAudioUrl) return null
  return {
    provider: 'fal',
    source,
    referenceAudioUrl,
    ...(providerId ? { providerId } : {}),
  }
}

function toBailianBinding(
  source: VoiceSource,
  voiceId: string | null,
  providerId?: string | null,
): BailianVoiceGenerationBinding | null {
  if (!voiceId) return null
  return {
    provider: 'bailian',
    source,
    voiceId,
    ...(providerId ? { providerId } : {}),
  }
}

function toOpenAICompatibleBinding(
  source: VoiceSource,
  voiceId: string | null,
  providerId?: string | null,
): OpenAICompatibleVoiceGenerationBinding | null {
  if (!voiceId) return null
  return {
    provider: 'openai-compatible',
    source,
    voiceId,
    ...(providerId ? { providerId } : {}),
  }
}

export function resolveVoiceBindingForProvider(params: {
  providerKey: string
  providerId?: string | null
  character?: CharacterVoiceFields | null
  speakerVoice?: SpeakerVoiceEntry | null
}): VoiceGenerationBinding | null {
  const providerKey = normalizeProviderKey(params.providerKey)
  if (!providerKey) return null

  const targetProviderId = normalizeProviderId(params.providerId)
  const characterAudioUrl = readTrimmedString(params.character?.customVoiceUrl)
  const characterVoiceId = readTrimmedString(params.character?.voiceId)
  const characterProviderId = normalizeProviderId(params.character?.voiceProvider)
  const characterProvider = normalizeCharacterProvider(params.character?.voiceProvider)

  if (providerKey === 'fal') {
    const fromCharacter = characterProvider && characterProvider !== 'fal'
      ? null
      : (isProviderIdCompatible({
          targetProviderKey: 'fal',
          targetProviderId,
          bindingProviderId: characterProviderId,
        }) ? toFalBinding('character', characterAudioUrl, characterProviderId) : null)
    if (fromCharacter) return fromCharacter
    if (params.speakerVoice?.provider !== 'fal') return null
    if (!isProviderIdCompatible({
      targetProviderKey: 'fal',
      targetProviderId,
      bindingProviderId: normalizeProviderId(params.speakerVoice.providerId),
    })) return null
    return toFalBinding(
      'speaker',
      readTrimmedString(params.speakerVoice.audioUrl),
      normalizeProviderId(params.speakerVoice.providerId),
    )
  }

  if (providerKey === 'bailian') {
    const fromCharacter = characterProvider && characterProvider !== 'bailian'
      ? null
      : (isProviderIdCompatible({
          targetProviderKey: 'bailian',
          targetProviderId,
          bindingProviderId: characterProviderId,
        }) ? toBailianBinding('character', characterVoiceId, characterProviderId) : null)
    if (fromCharacter) return fromCharacter
    if (params.speakerVoice?.provider !== 'bailian') return null
    if (!isProviderIdCompatible({
      targetProviderKey: 'bailian',
      targetProviderId,
      bindingProviderId: normalizeProviderId(params.speakerVoice.providerId),
    })) return null
    return toBailianBinding(
      'speaker',
      readTrimmedString(params.speakerVoice.voiceId),
      normalizeProviderId(params.speakerVoice.providerId),
    )
  }

  const fromCharacter = characterProvider && characterProvider !== 'openai-compatible'
    ? null
    : (isProviderIdCompatible({
        targetProviderKey: 'openai-compatible',
        targetProviderId,
        bindingProviderId: characterProviderId,
      }) ? toOpenAICompatibleBinding('character', characterVoiceId, characterProviderId) : null)
  if (fromCharacter) return fromCharacter
  if (params.speakerVoice?.provider !== 'openai-compatible') return null
  if (!isProviderIdCompatible({
    targetProviderKey: 'openai-compatible',
    targetProviderId,
    bindingProviderId: normalizeProviderId(params.speakerVoice.providerId),
  })) return null
  return toOpenAICompatibleBinding(
    'speaker',
    readTrimmedString(params.speakerVoice.voiceId),
    normalizeProviderId(params.speakerVoice.providerId),
  )
}

export function hasVoiceBindingForProvider(params: {
  providerKey: string
  providerId?: string | null
  character?: CharacterVoiceFields | null
  speakerVoice?: SpeakerVoiceEntry | null
}): boolean {
  return !!resolveVoiceBindingForProvider(params)
}

export function hasAnyVoiceBinding(params: {
  character?: CharacterVoiceFields | null
  speakerVoice?: SpeakerVoiceEntry | null
}): boolean {
  const characterAudioUrl = readTrimmedString(params.character?.customVoiceUrl)
  const characterVoiceId = readTrimmedString(params.character?.voiceId)
  if (characterAudioUrl || characterVoiceId) return true

  if (!params.speakerVoice) return false
  if (params.speakerVoice.provider === 'fal') {
    return !!readTrimmedString(params.speakerVoice.audioUrl)
  }
  return !!readTrimmedString(params.speakerVoice.voiceId)
}

export function getSpeakerVoicePreviewUrl(speakerVoice?: SpeakerVoiceEntry | null): string | null {
  if (!speakerVoice) return null
  if (speakerVoice.provider === 'fal') {
    return readTrimmedString(speakerVoice.audioUrl)
  }
  return readTrimmedString(speakerVoice.previewAudioUrl)
}
