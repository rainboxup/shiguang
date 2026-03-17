import { describe, expect, it } from 'vitest'
import { planSpeakerVoiceProviderIdBackfill } from '@/lib/voice/speaker-voice-provider-id-backfill'

describe('speaker voice provider id backfill', () => {
  it('adds missing providerId for legacy key-only speaker bindings', () => {
    const plan = planSpeakerVoiceProviderIdBackfill([
      {
        id: 'episode-1',
        speakerVoices: JSON.stringify({
          Narrator: {
            provider: 'openai-compatible',
            voiceType: 'rainboxs-designed',
            voiceId: 'rbx_voice_001',
          },
          Guide: {
            provider: 'fal',
            voiceType: 'uploaded',
            audioUrl: 'voice/storage/fal.wav',
          },
        }),
      },
    ])

    expect(plan.summary).toEqual({
      scanned: 1,
      unchanged: 0,
      updated: 1,
      unresolved: 0,
    })

    const payload = JSON.parse(plan.updates[0].speakerVoices) as Record<string, unknown>
    expect(payload.Narrator).toEqual({
      provider: 'openai-compatible',
      providerId: 'openai-compatible',
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
    })
    expect(payload.Guide).toEqual({
      provider: 'fal',
      providerId: 'fal',
      voiceType: 'uploaded',
      audioUrl: 'voice/storage/fal.wav',
    })
  })

  it('normalizes provider field containing exact provider id into provider + providerId', () => {
    const plan = planSpeakerVoiceProviderIdBackfill([
      {
        id: 'episode-2',
        speakerVoices: JSON.stringify({
          Narrator: {
            provider: 'openai-compatible:rainboxs',
            voiceType: 'rainboxs-designed',
            voiceId: 'rbx_voice_001',
          },
        }),
      },
    ])

    expect(plan.summary.updated).toBe(1)
    const payload = JSON.parse(plan.updates[0].speakerVoices) as Record<string, unknown>
    expect(payload.Narrator).toEqual({
      provider: 'openai-compatible',
      providerId: 'openai-compatible:rainboxs',
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
    })
  })

  it('marks invalid json rows as unresolved', () => {
    const plan = planSpeakerVoiceProviderIdBackfill([
      {
        id: 'episode-3',
        speakerVoices: '{bad json}',
      },
    ])

    expect(plan.summary).toEqual({
      scanned: 1,
      unchanged: 0,
      updated: 0,
      unresolved: 1,
    })
    expect(plan.updates).toEqual([])
  })
})
