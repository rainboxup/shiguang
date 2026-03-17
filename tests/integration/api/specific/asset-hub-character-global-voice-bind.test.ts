import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  globalCharacter: {
    findUnique: vi.fn(),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'character-1',
      ...data,
      appearances: [],
    })),
  },
  globalVoice: {
    findFirst: vi.fn(),
  },
  globalAssetFolder: {
    findUnique: vi.fn(async () => null),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/providers/bailian', () => ({
  collectBailianManagedVoiceIds: vi.fn(() => []),
  cleanupUnreferencedBailianVoices: vi.fn(async () => undefined),
}))

describe('api specific - asset hub character global voice bind', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.globalCharacter.findUnique.mockResolvedValue({
      id: 'character-1',
      userId: 'user-1',
    })
  })

  it('syncs bound global voice fields onto the character when globalVoiceId is provided', async () => {
    prismaMock.globalVoice.findFirst.mockResolvedValue({
      id: 'voice-global-1',
      provider: 'openai-compatible:rainboxs',
      voiceId: 'rbx_voice_001',
      voiceType: 'rainboxs-designed',
      customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
    })

    const mod = await import('@/app/api/asset-hub/characters/[characterId]/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/characters/character-1',
      method: 'PATCH',
      body: {
        globalVoiceId: 'voice-global-1',
      },
    })

    const res = await mod.PATCH(req, { params: Promise.resolve({ characterId: 'character-1' }) })

    expect(res.status).toBe(200)
    expect(prismaMock.globalVoice.findFirst).toHaveBeenCalledWith({
      where: { id: 'voice-global-1', userId: 'user-1' },
    })
    expect(prismaMock.globalCharacter.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'character-1' },
      data: expect.objectContaining({
        globalVoiceId: 'voice-global-1',
        voiceId: 'rbx_voice_001',
        voiceType: 'rainboxs-designed',
        voiceProvider: 'openai-compatible:rainboxs',
        customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
      }),
    }))
  })

  it('returns INVALID_PARAMS when globalVoiceId does not belong to the user', async () => {
    prismaMock.globalVoice.findFirst.mockResolvedValue(null)

    const mod = await import('@/app/api/asset-hub/characters/[characterId]/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/characters/character-1',
      method: 'PATCH',
      body: {
        globalVoiceId: 'voice-global-missing',
      },
    })

    const res = await mod.PATCH(req, { params: Promise.resolve({ characterId: 'character-1' }) })
    const body = await res.json() as { error?: { code?: string } }

    expect(res.status).toBe(400)
    expect(body.error?.code).toBe('INVALID_PARAMS')
    expect(prismaMock.globalCharacter.update).not.toHaveBeenCalled()
  })
})
