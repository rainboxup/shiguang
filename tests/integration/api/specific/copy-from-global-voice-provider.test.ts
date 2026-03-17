import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireProjectAuthLight: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  globalCharacter: {
    findFirst: vi.fn(),
  },
  globalLocation: {
    findFirst: vi.fn(),
  },
  globalVoice: {
    findFirst: vi.fn(),
  },
  novelPromotionProject: {
    findUnique: vi.fn(async () => ({ id: 'np-project-1' })),
  },
  novelPromotionCharacter: {
    findFirst: vi.fn(),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'character-1',
      ...data,
    })),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

describe('api specific - copy from global voice provider propagation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionProject.findUnique.mockResolvedValue({
      id: 'np-project-1',
    })
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValue({
      id: 'character-1',
      name: 'Hero',
    })
  })

  it('copies explicit global voice provider id onto project character', async () => {
    prismaMock.globalVoice.findFirst.mockResolvedValue({
      id: 'global-voice-1',
      name: 'Rainboxs Voice',
      provider: 'openai-compatible:rainboxs',
      voiceId: 'rbx_voice_001',
      voiceType: 'rainboxs-designed',
      customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
    })

    const mod = await import('@/app/api/novel-promotion/[projectId]/copy-from-global/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/copy-from-global',
      method: 'POST',
      body: {
        type: 'voice',
        targetId: 'character-1',
        globalAssetId: 'global-voice-1',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })

    expect(res.status).toBe(200)
    expect(prismaMock.novelPromotionCharacter.update).toHaveBeenCalledWith({
      where: { id: 'character-1' },
      data: {
        voiceProvider: 'openai-compatible:rainboxs',
        voiceId: 'rbx_voice_001',
        voiceType: 'rainboxs-designed',
        customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
      },
    })
  })

  it('falls back to inferred provider key when legacy global voice has no explicit provider', async () => {
    prismaMock.globalVoice.findFirst.mockResolvedValue({
      id: 'global-voice-legacy',
      name: 'Legacy Rainboxs Voice',
      provider: null,
      voiceId: 'rbx_voice_legacy_001',
      voiceType: 'rainboxs-designed',
      customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
    })

    const mod = await import('@/app/api/novel-promotion/[projectId]/copy-from-global/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/copy-from-global',
      method: 'POST',
      body: {
        type: 'voice',
        targetId: 'character-1',
        globalAssetId: 'global-voice-legacy',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })

    expect(res.status).toBe(200)
    expect(prismaMock.novelPromotionCharacter.update).toHaveBeenCalledWith({
      where: { id: 'character-1' },
      data: {
        voiceProvider: 'openai-compatible',
        voiceId: 'rbx_voice_legacy_001',
        voiceType: 'rainboxs-designed',
        customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
      },
    })
  })

  it('returns NOT_FOUND when target character is outside the authenticated project scope', async () => {
    prismaMock.globalVoice.findFirst.mockResolvedValue({
      id: 'global-voice-1',
      name: 'Rainboxs Voice',
      provider: 'openai-compatible:rainboxs',
      voiceId: 'rbx_voice_001',
      voiceType: 'rainboxs-designed',
      customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
    })
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValueOnce(null)

    const mod = await import('@/app/api/novel-promotion/[projectId]/copy-from-global/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/copy-from-global',
      method: 'POST',
      body: {
        type: 'voice',
        targetId: 'character-outside-project',
        globalAssetId: 'global-voice-1',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionCharacter.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'character-outside-project',
        novelPromotionProjectId: 'np-project-1',
      },
    })
    expect(prismaMock.novelPromotionCharacter.update).not.toHaveBeenCalled()
  })
})
