import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  userPreference: {
    findUnique: vi.fn(async () => ({
      customModels: JSON.stringify([
        {
          modelId: 'qwen3-tts-vd-2026-01-26',
          modelKey: 'bailian::qwen3-tts-vd-2026-01-26',
          name: 'Qwen3 TTS',
          type: 'audio',
          provider: 'bailian',
        },
        {
          modelId: 'qwen-voice-design',
          modelKey: 'bailian::qwen-voice-design',
          name: 'Qwen Voice Design',
          type: 'audio',
          provider: 'bailian',
        },
        {
          modelId: 'speech-2.8-turbo',
          modelKey: 'openai-compatible:rainboxs::speech-2.8-turbo',
          name: 'Speech 2.8 Turbo',
          type: 'audio',
          provider: 'openai-compatible:rainboxs',
        },
        {
          modelId: 'Voice Design',
          modelKey: 'openai-compatible:rainboxs::Voice Design',
          name: 'Voice Design',
          type: 'audio',
          provider: 'openai-compatible:rainboxs',
        },
      ]),
      customProviders: JSON.stringify([
        {
          id: 'bailian',
          name: 'Alibaba Bailian',
          apiKey: 'k-bailian',
        },
        {
          id: 'openai-compatible:rainboxs',
          name: 'Rainboxs',
          apiKey: 'k-rainboxs',
        },
      ]),
    })),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/model-capabilities/catalog', () => ({
  findBuiltinCapabilities: vi.fn(() => undefined),
}))
vi.mock('@/lib/model-pricing/catalog', () => ({
  findBuiltinPricingCatalogEntry: vi.fn(() => undefined),
}))

describe('api specific - user models audio filter', () => {
  const routeContext = { params: Promise.resolve({}) }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('excludes voice design models from the audio model list', async () => {
    const mod = await import('@/app/api/user/models/route')
    const req = buildMockRequest({
      path: '/api/user/models',
      method: 'GET',
    })
    const res = await mod.GET(req, routeContext)

    expect(res.status).toBe(200)
    const body = await res.json() as { audio: Array<{ value: string }> }
    expect(body.audio.map((item) => item.value)).toEqual([
      'bailian::qwen3-tts-vd-2026-01-26',
      'openai-compatible:rainboxs::speech-2.8-turbo',
    ])
  })
})
