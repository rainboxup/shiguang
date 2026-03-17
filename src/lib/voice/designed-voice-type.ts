import { getProviderKey } from '@/lib/api-config'
import { parseModelKeyStrict } from '@/lib/model-config-contract'

export type ManagedDesignedVoiceType = 'qwen-designed' | 'rainboxs-designed'

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function resolveDesignedVoiceType(input: {
  voiceType?: string | null
  providerId?: string | null
  modelKey?: string | null
}): ManagedDesignedVoiceType {
  const explicitVoiceType = readTrimmedString(input.voiceType)
  if (explicitVoiceType === 'qwen-designed' || explicitVoiceType === 'rainboxs-designed') {
    return explicitVoiceType
  }

  const parsedModel = parseModelKeyStrict(readTrimmedString(input.modelKey))
  const providerId = readTrimmedString(input.providerId) || parsedModel?.provider || 'bailian'
  const providerKey = getProviderKey(providerId).toLowerCase()
  if (providerKey === 'openai-compatible') {
    return 'rainboxs-designed'
  }
  return 'qwen-designed'
}
