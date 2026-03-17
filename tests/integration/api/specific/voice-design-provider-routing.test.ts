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
  userPreference: {
    findUnique: vi.fn(),
  },
}))

const submitTaskMock = vi.hoisted(() => vi.fn(async () => ({
  taskId: 'task-voice-design-1',
  async: true as const,
})))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/task/submitter', () => ({
  submitTask: submitTaskMock,
}))
vi.mock('@/lib/task/resolve-locale', () => ({
  resolveRequiredTaskLocale: vi.fn(() => 'zh'),
}))
vi.mock('@/lib/billing', () => ({
  buildDefaultTaskBillingInfo: vi.fn(() => ({ mode: 'default' })),
}))
vi.mock('@/lib/providers/bailian/voice-design', () => ({
  validateVoicePrompt: vi.fn(() => ({ valid: true })),
  validatePreviewText: vi.fn(() => ({ valid: true })),
}))

describe('api specific - voice design provider routing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('asset hub voice-design submits the selected bailian voiceDesignModel in task payload', async () => {
    prismaMock.userPreference.findUnique.mockResolvedValue({
      voiceDesignModel: 'bailian::qwen-voice-design',
    })

    const mod = await import('@/app/api/asset-hub/voice-design/route')
    const req = buildMockRequest({
      path: '/api/asset-hub/voice-design',
      method: 'POST',
      body: {
        voicePrompt: '成熟稳重男声',
        previewText: '你好测试',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({}) })

    expect(res.status).toBe(200)
    expect(submitTaskMock).toHaveBeenCalledWith(expect.objectContaining({
      payload: expect.objectContaining({
        voiceDesignModel: 'bailian::qwen-voice-design',
      }),
    }))
  })

  it('project voice-design rejects unsupported non-bailian voiceDesignModel before task submission', async () => {
    prismaMock.userPreference.findUnique.mockResolvedValue({
      voiceDesignModel: 'openai-compatible:rainboxs::Voice Design',
    })

    const mod = await import('@/app/api/novel-promotion/[projectId]/voice-design/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/voice-design',
      method: 'POST',
      body: {
        voicePrompt: '温柔女声',
        previewText: '你好世界',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json() as { error?: { code?: string; message?: string } }

    expect(res.status).toBe(400)
    expect(body.error?.code).toBe('INVALID_PARAMS')
    expect(submitTaskMock).not.toHaveBeenCalled()
  })
})
