import { describe, expect, it } from 'vitest'
import {
  buildSpeakerVoicePatchFromGlobalVoice,
  resolveGlobalVoiceProvider,
} from '@/lib/voice/global-voice-selection'

describe('global voice selection', () => {
  it('resolves bailian provider for qwen-designed managed voice ids', () => {
    expect(resolveGlobalVoiceProvider({
      voiceType: 'qwen-designed',
      voiceId: 'qwen-tts-vd-001',
      customVoiceUrl: 'voice/qwen-preview.wav',
    })).toBe('bailian')
  })

  it('resolves openai-compatible provider for rainboxs-designed managed voice ids', () => {
    expect(resolveGlobalVoiceProvider({
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
      customVoiceUrl: 'voice/rainboxs-preview.wav',
    })).toBe('openai-compatible')
  })

  it('normalizes persisted provider ids back to runtime provider keys', () => {
    expect(resolveGlobalVoiceProvider({
      provider: 'openai-compatible:rainboxs',
      voiceType: 'uploaded',
      voiceId: 'rbx_voice_001',
      customVoiceUrl: 'voice/rainboxs-preview.wav',
    })).toBe('openai-compatible')
  })

  it('resolves fal provider for uploaded reference audio without managed voice id', () => {
    expect(resolveGlobalVoiceProvider({
      voiceType: 'uploaded',
      voiceId: null,
      customVoiceUrl: 'voice/uploaded-reference.wav',
    })).toBe('fal')
  })

  it('builds a speaker voice patch from a managed rainboxs voice without provider guessing in the caller', () => {
    expect(buildSpeakerVoicePatchFromGlobalVoice({
      provider: 'openai-compatible',
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
      customVoiceUrl: 'voice/rainboxs-preview.wav',
    })).toEqual({
      provider: 'openai-compatible',
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
      previewAudioUrl: 'voice/rainboxs-preview.wav',
    })
  })

  it('builds a speaker voice patch from uploaded reference audio', () => {
    expect(buildSpeakerVoicePatchFromGlobalVoice({
      provider: 'fal',
      voiceType: 'uploaded',
      voiceId: null,
      customVoiceUrl: 'voice/uploaded-reference.wav',
    })).toEqual({
      provider: 'fal',
      voiceType: 'uploaded',
      audioUrl: 'voice/uploaded-reference.wav',
    })
  })
})
