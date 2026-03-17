import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  requireProjectAuthLight: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  globalCharacter: {
    findFirst: vi.fn(async () => ({ id: 'character-1' })),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'character-1',
      ...data,
    })),
  },
  novelPromotionCharacter: {
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'character-1',
      ...data,
    })),
  },
}))

const storageMock = vi.hoisted(() => ({
  generateUniqueKey: vi.fn(() => 'voice/custom/project-1/character-1.wav'),
  uploadObject: vi.fn(async () => 'voice/storage/custom-voice.wav'),
  getSignedUrl: vi.fn((key: string) => `signed://${key}`),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => ({
  generateUniqueKey: storageMock.generateUniqueKey,
  uploadObject: storageMock.uploadObject,
  getSignedUrl: storageMock.getSignedUrl,
}))

describe('api specific - character voice provider type persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('asset hub character-voice POST respects provided voiceDesign.voiceType', async () => {
    const mod = await import('@/app/api/asset-hub/character-voice/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/character-voice',
      method: 'POST',
      body: {
        characterId: 'character-1',
        voiceDesign: {
          voiceId: 'rbx_voice_001',
          voiceType: 'rainboxs-designed',
          audioBase64: Buffer.from('test-audio').toString('base64'),
        },
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({}) })

    expect(res.status).toBe(200)
    expect(prismaMock.globalCharacter.update).toHaveBeenCalledWith({
      where: { id: 'character-1' },
      data: {
        voiceType: 'rainboxs-designed',
        voiceId: 'rbx_voice_001',
        voiceProvider: 'openai-compatible',
        customVoiceUrl: 'voice/storage/custom-voice.wav',
      },
    })
  })

  it('project character-voice POST respects provided voiceDesign.voiceType', async () => {
    const mod = await import('@/app/api/novel-promotion/[projectId]/character-voice/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character-voice',
      method: 'POST',
      body: {
        characterId: 'character-1',
        voiceDesign: {
          voiceId: 'rbx_voice_001',
          voiceType: 'rainboxs-designed',
          audioBase64: Buffer.from('test-audio').toString('base64'),
        },
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })

    expect(res.status).toBe(200)
    expect(prismaMock.novelPromotionCharacter.update).toHaveBeenCalledWith({
      where: { id: 'character-1' },
      data: {
        voiceType: 'rainboxs-designed',
        voiceId: 'rbx_voice_001',
        voiceProvider: 'openai-compatible',
        customVoiceUrl: 'voice/storage/custom-voice.wav',
      },
    })
  })
})
