import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  globalVoice: {
    findUnique: vi.fn(),
    delete: vi.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id })),
  },
}))

const managedCleanupMock = vi.hoisted(() => ({
  collectManagedVoiceRefs: vi.fn(),
  cleanupUnreferencedManagedVoices: vi.fn(async () => ({
    requestedVoiceRefs: [],
    skippedReferencedVoiceRefs: [],
    skippedUnsupportedVoiceRefs: [],
    deletedVoiceRefs: [],
  })),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/voice/managed-voice-cleanup', () => managedCleanupMock)

describe('api specific - asset hub voice delete cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.globalVoice.findUnique.mockResolvedValue({
      id: 'voice-1',
      userId: 'user-1',
      provider: 'openai-compatible:rainboxs',
      voiceId: 'rbx_voice_001',
      voiceType: 'rainboxs-designed',
    })
    managedCleanupMock.collectManagedVoiceRefs.mockReturnValue([
      { provider: 'openai-compatible', voiceId: 'rbx_voice_001' },
    ])
  })

  it('runs managed voice cleanup before deleting a global voice asset', async () => {
    const mod = await import('@/app/api/asset-hub/voices/[id]/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/voices/voice-1',
      method: 'DELETE',
    })

    const res = await mod.DELETE(req, { params: Promise.resolve({ id: 'voice-1' }) })

    expect(res.status).toBe(200)
    expect(managedCleanupMock.collectManagedVoiceRefs).toHaveBeenCalledWith([
      {
        provider: 'openai-compatible:rainboxs',
        voiceId: 'rbx_voice_001',
        voiceType: 'rainboxs-designed',
      },
    ])
    expect(managedCleanupMock.cleanupUnreferencedManagedVoices).toHaveBeenCalledWith({
      voiceRefs: [{ provider: 'openai-compatible', voiceId: 'rbx_voice_001' }],
      scope: {
        userId: 'user-1',
        excludeGlobalVoiceId: 'voice-1',
      },
    })
    expect(prismaMock.globalVoice.delete).toHaveBeenCalledWith({
      where: { id: 'voice-1' },
    })
  })
})
