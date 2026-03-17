import { describe, expect, it } from 'vitest'
import {
  inferLegacyGlobalVoiceProvider,
  planGlobalVoiceProviderBackfill,
} from '@/lib/voice/global-voice-provider-backfill'

describe('global voice provider backfill', () => {
  it('infers canonical provider keys for legacy global voice rows', () => {
    expect(inferLegacyGlobalVoiceProvider({
      id: 'voice-bailian',
      provider: null,
      voiceType: 'qwen-designed',
      voiceId: 'qwen-tts-vd-1',
      customVoiceUrl: 'voice/qwen-preview.wav',
    })).toBe('bailian')

    expect(inferLegacyGlobalVoiceProvider({
      id: 'voice-rainboxs',
      provider: null,
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
      customVoiceUrl: 'voice/rainboxs-preview.wav',
    })).toBe('openai-compatible')

    expect(inferLegacyGlobalVoiceProvider({
      id: 'voice-uploaded',
      provider: null,
      voiceType: 'uploaded',
      voiceId: null,
      customVoiceUrl: 'voice/uploaded.wav',
    })).toBe('fal')
  })

  it('keeps explicit provider ids unchanged', () => {
    expect(inferLegacyGlobalVoiceProvider({
      id: 'voice-explicit',
      provider: 'openai-compatible:rainboxs',
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
      customVoiceUrl: 'voice/rainboxs-preview.wav',
    })).toBe('openai-compatible:rainboxs')
  })

  it('plans only rows that need a provider backfill and reports unresolved legacy rows', () => {
    const plan = planGlobalVoiceProviderBackfill([
      {
        id: 'voice-1',
        provider: null,
        voiceType: 'qwen-designed',
        voiceId: 'qwen-tts-vd-1',
        customVoiceUrl: 'voice/qwen-preview.wav',
      },
      {
        id: 'voice-2',
        provider: null,
        voiceType: 'uploaded',
        voiceId: null,
        customVoiceUrl: 'voice/uploaded.wav',
      },
      {
        id: 'voice-3',
        provider: 'openai-compatible:rainboxs',
        voiceType: 'rainboxs-designed',
        voiceId: 'rbx_voice_001',
        customVoiceUrl: 'voice/rainboxs-preview.wav',
      },
      {
        id: 'voice-4',
        provider: null,
        voiceType: null,
        voiceId: null,
        customVoiceUrl: null,
      },
    ])

    expect(plan.updates).toEqual([
      { id: 'voice-1', provider: 'bailian' },
      { id: 'voice-2', provider: 'fal' },
    ])
    expect(plan.summary).toEqual({
      scanned: 4,
      unchanged: 1,
      updated: 2,
      unresolved: 1,
    })
  })
})
