import { getProviderKey } from '@/lib/api-config'
import type { SpeakerVoicePatch, SupportedAudioProviderKey } from '@/lib/voice/provider-voice-binding'

export interface GlobalVoiceSelectionInput {
  provider?: string | null
  voiceType?: string | null
  voiceId?: string | null
  customVoiceUrl?: string | null
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeProvider(value: string | null): SupportedAudioProviderKey | null {
  if (!value) return null
  const providerKey = getProviderKey(value).toLowerCase()
  if (providerKey === 'fal' || providerKey === 'bailian' || providerKey === 'openai-compatible') {
    return providerKey
  }
  return null
}

export function resolveStoredVoiceProviderId(input: GlobalVoiceSelectionInput): string | null {
  const explicitProvider = readTrimmedString(input.provider)
  if (explicitProvider) return explicitProvider

  const providerKey = resolveGlobalVoiceProvider(input)
  return providerKey || null
}

export function resolveGlobalVoiceProvider(input: GlobalVoiceSelectionInput): SupportedAudioProviderKey | null {
  const explicitProvider = normalizeProvider(readTrimmedString(input.provider))
  if (explicitProvider) return explicitProvider

  const voiceId = readTrimmedString(input.voiceId)
  const voiceType = readTrimmedString(input.voiceType)
  const customVoiceUrl = readTrimmedString(input.customVoiceUrl)

  if (voiceId) {
    if (voiceType === 'rainboxs-designed') return 'openai-compatible'
    return 'bailian'
  }

  if (customVoiceUrl) {
    return 'fal'
  }

  return null
}

export function buildSpeakerVoicePatchFromGlobalVoice(
  input: GlobalVoiceSelectionInput,
): SpeakerVoicePatch | null {
  const provider = resolveGlobalVoiceProvider(input)
  const voiceType = readTrimmedString(input.voiceType) || 'uploaded'
  const voiceId = readTrimmedString(input.voiceId)
  const previewAudioUrl = readTrimmedString(input.customVoiceUrl)

  if (provider === 'fal') {
    if (!previewAudioUrl) return null
    return {
      provider: 'fal',
      voiceType,
      audioUrl: previewAudioUrl,
    }
  }

  if (provider === 'bailian' || provider === 'openai-compatible') {
    if (!voiceId) return null
    return {
      provider,
      voiceType,
      voiceId,
      ...(previewAudioUrl ? { previewAudioUrl } : {}),
    }
  }

  return null
}
