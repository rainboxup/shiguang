import { beforeEach, describe, expect, it, vi } from 'vitest'

const prismaMock = vi.hoisted(() => ({
  novelPromotionProject: {
    findUnique: vi.fn(),
  },
  novelPromotionCharacter: {
    findMany: vi.fn(),
  },
  globalCharacter: {
    findMany: vi.fn(),
  },
  globalVoice: {
    findMany: vi.fn(),
  },
  novelPromotionEpisode: {
    findMany: vi.fn(),
  },
}))

const getProviderConfigMock = vi.hoisted(() => vi.fn())
const deleteBailianVoiceMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/prisma', () => ({
  prisma: prismaMock,
}))

vi.mock('@/lib/api-config', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api-config')>('@/lib/api-config')
  return {
    ...actual,
    getProviderConfig: getProviderConfigMock,
  }
})

vi.mock('@/lib/providers/bailian/voice-manage', () => ({
  deleteBailianVoice: deleteBailianVoiceMock,
}))

import {
  collectManagedVoiceRefs,
  collectProjectManagedVoiceRefs,
  cleanupUnreferencedManagedVoices,
  resolveManagedVoiceRef,
} from '@/lib/voice/managed-voice-cleanup'

describe('managed voice cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionCharacter.findMany.mockResolvedValue([])
    prismaMock.globalCharacter.findMany.mockResolvedValue([])
    prismaMock.globalVoice.findMany.mockResolvedValue([])
    prismaMock.novelPromotionEpisode.findMany.mockResolvedValue([])
    getProviderConfigMock.mockResolvedValue({ apiKey: 'bl-key' })
    deleteBailianVoiceMock.mockResolvedValue({ requestId: 'req-1' })
  })

  it('resolves managed refs for both bailian and rainboxs voice bindings', () => {
    expect(resolveManagedVoiceRef({
      voiceType: 'qwen-designed',
      voiceId: 'qwen-tts-vd-1',
    })).toEqual({
      provider: 'bailian',
      voiceId: 'qwen-tts-vd-1',
    })

    expect(resolveManagedVoiceRef({
      voiceType: 'rainboxs-designed',
      voiceId: 'rbx_voice_001',
    })).toEqual({
      provider: 'openai-compatible',
      voiceId: 'rbx_voice_001',
    })
  })

  it('collects and deduplicates managed refs across providers', () => {
    const refs = collectManagedVoiceRefs([
      { voiceType: 'qwen-designed', voiceId: 'qwen-tts-vd-1' },
      { voiceType: 'qwen-designed', voiceId: 'qwen-tts-vd-1' },
      { voiceType: 'rainboxs-designed', voiceId: 'rbx_voice_001' },
      { voiceType: 'uploaded', voiceId: 'custom-1' },
    ])

    expect(refs).toEqual([
      { provider: 'bailian', voiceId: 'qwen-tts-vd-1' },
      { provider: 'openai-compatible', voiceId: 'rbx_voice_001' },
    ])
  })

  it('deletes only unreferenced bailian refs and reports unsupported rainboxs cleanup separately', async () => {
    prismaMock.globalVoice.findMany.mockResolvedValue([
      { id: 'global-1', voiceId: 'qwen-tts-vd-1', voiceType: 'qwen-designed' },
    ])

    const result = await cleanupUnreferencedManagedVoices({
      voiceRefs: [
        { provider: 'bailian', voiceId: 'qwen-tts-vd-1' },
        { provider: 'bailian', voiceId: 'qwen-tts-vd-2' },
        { provider: 'openai-compatible', voiceId: 'rbx_voice_001' },
      ],
      scope: {
        userId: 'user-1',
      },
    })

    expect(getProviderConfigMock).toHaveBeenCalledWith('user-1', 'bailian')
    expect(deleteBailianVoiceMock).toHaveBeenCalledTimes(1)
    expect(deleteBailianVoiceMock).toHaveBeenCalledWith({
      apiKey: 'bl-key',
      voiceId: 'qwen-tts-vd-2',
    })
    expect(result).toEqual({
      requestedVoiceRefs: [
        { provider: 'bailian', voiceId: 'qwen-tts-vd-1' },
        { provider: 'bailian', voiceId: 'qwen-tts-vd-2' },
        { provider: 'openai-compatible', voiceId: 'rbx_voice_001' },
      ],
      skippedReferencedVoiceRefs: [
        { provider: 'bailian', voiceId: 'qwen-tts-vd-1' },
      ],
      skippedUnsupportedVoiceRefs: [
        { provider: 'openai-compatible', voiceId: 'rbx_voice_001' },
      ],
      deletedVoiceRefs: [
        { provider: 'bailian', voiceId: 'qwen-tts-vd-2' },
      ],
    })
  })

  it('collects managed refs from project characters and speaker voices including legacy rainboxs bindings', async () => {
    prismaMock.novelPromotionProject.findUnique.mockResolvedValue({
      characters: [
        { voiceId: 'qwen-tts-vd-character', voiceType: 'qwen-designed' },
        { voiceId: 'rbx_character_1', voiceType: 'rainboxs-designed' },
      ],
      episodes: [
        {
          speakerVoices: JSON.stringify({
            Narrator: { voiceType: 'qwen-designed', voiceId: 'qwen-tts-vd-inline' },
            Guest: { voiceType: 'rainboxs-designed', voiceId: 'rbx_inline_1' },
            ExplicitGuest: { provider: 'openai-compatible:rainboxs', voiceType: 'uploaded', voiceId: 'rbx_explicit_1' },
          }),
        },
      ],
    })

    const refs = await collectProjectManagedVoiceRefs('project-1')
    expect(refs).toEqual([
      { provider: 'bailian', voiceId: 'qwen-tts-vd-character' },
      { provider: 'openai-compatible', voiceId: 'rbx_character_1' },
      { provider: 'bailian', voiceId: 'qwen-tts-vd-inline' },
      { provider: 'openai-compatible', voiceId: 'rbx_inline_1' },
      { provider: 'openai-compatible', voiceId: 'rbx_explicit_1' },
    ])
  })
})
