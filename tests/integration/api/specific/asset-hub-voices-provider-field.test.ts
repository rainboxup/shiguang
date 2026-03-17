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
    findMany: vi.fn(),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/media/attach', () => ({
  attachMediaFieldsToGlobalVoice: vi.fn(async (voice: Record<string, unknown>) => voice),
}))

describe('api specific - asset hub voices provider field', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns explicit provider metadata for managed and uploaded voices', async () => {
    prismaMock.globalVoice.findMany.mockResolvedValue([
      {
        id: 'voice-rbx',
        name: 'Rainboxs Voice',
        provider: 'openai-compatible:rainboxs',
        voiceId: 'rbx_voice_001',
        voiceType: 'rainboxs-designed',
        customVoiceUrl: 'voice/rainboxs-preview.wav',
        createdAt: new Date('2026-03-17T00:00:00.000Z'),
      },
      {
        id: 'voice-uploaded',
        name: 'Uploaded Voice',
        provider: 'fal',
        voiceId: null,
        voiceType: 'uploaded',
        customVoiceUrl: 'voice/uploaded-reference.wav',
        createdAt: new Date('2026-03-17T00:00:00.000Z'),
      },
    ])

    const mod = await import('@/app/api/asset-hub/voices/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/voices',
      method: 'GET',
    })

    const res = await mod.GET(req, { params: Promise.resolve({}) })
    const body = await res.json() as {
      voices: Array<{ id: string; provider?: string | null }>
    }

    expect(res.status).toBe(200)
    expect(body.voices).toEqual([
      expect.objectContaining({
        id: 'voice-rbx',
        provider: 'openai-compatible:rainboxs',
      }),
      expect.objectContaining({
        id: 'voice-uploaded',
        provider: 'fal',
      }),
    ])
  })
})
