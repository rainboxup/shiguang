import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireProjectAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion', name: 'Project 1' },
  })),
  requireProjectAuthLight: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion', name: 'Project 1' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  novelPromotionPanel: {
    findFirst: vi.fn(async () => ({ id: 'panel-1' })),
    update: vi.fn(async () => ({ id: 'panel-1' })),
  },
  novelPromotionEpisode: {
    findFirst: vi.fn(async () => ({ id: 'episode-1' })),
  },
  characterAppearance: {
    findFirst: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({ id: 'location-1', images: [{ id: 'location-image-1' }] })),
  },
  novelPromotionStoryboard: {
    findFirst: vi.fn(async () => ({ id: 'storyboard-1' })),
  },
}))

const submitTaskMock = vi.hoisted(() => vi.fn(async () => ({
  success: true,
  async: true,
  taskId: 'task-1',
  runId: null,
  status: 'queued',
  deduped: false,
})))

const maybeSubmitLLMTaskMock = vi.hoisted(() => vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 })))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/task/submitter', () => ({ submitTask: submitTaskMock }))
vi.mock('@/lib/llm-observe/route-task', () => ({ maybeSubmitLLMTask: maybeSubmitLLMTaskMock }))
vi.mock('@/lib/task/resolve-locale', () => ({
  resolveRequiredTaskLocale: vi.fn(() => 'zh'),
}))
vi.mock('@/lib/billing', () => ({
  buildDefaultTaskBillingInfo: vi.fn(() => ({ mode: 'default' })),
}))
vi.mock('@/lib/task/ui-payload', () => ({
  withTaskUiPayload: vi.fn((payload) => payload),
}))
vi.mock('@/lib/task/has-output', () => ({
  hasCharacterAppearanceOutput: vi.fn(async () => false),
  hasLocationImageOutput: vi.fn(async () => false),
  hasPanelImageOutput: vi.fn(async () => false),
}))
vi.mock('@/lib/config-service', () => ({
  getProjectModelConfig: vi.fn(async () => ({
    characterModel: 'img::character',
    locationModel: 'img::location',
    storyboardModel: 'img::storyboard',
  })),
  buildImageBillingPayload: vi.fn(async ({ basePayload }: { basePayload: Record<string, unknown> }) => basePayload),
  resolveProjectModelCapabilityGenerationOptions: vi.fn(async () => ({ resolution: '1024x1024' })),
}))
vi.mock('@/lib/api-config', () => ({
  resolveModelSelection: vi.fn(async () => ({ model: 'img::storyboard' })),
}))

describe('api specific - project scope image regenerate routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValue({ id: 'panel-1' })
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValue({ id: 'episode-1' })
    prismaMock.characterAppearance.findFirst.mockResolvedValue({ id: 'appearance-1' })
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({ id: 'location-1', images: [{ id: 'location-image-1' }] })
    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValue({ id: 'storyboard-1' })
  })

  it('rejects ai-modify-shot-prompt when panel is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/ai-modify-shot-prompt/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/ai-modify-shot-prompt',
      method: 'POST',
      body: {
        panelId: 'panel-outside-project',
        currentPrompt: 'old prompt',
        modifyInstruction: 'make it darker',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects panel-link when panel index is outside the authenticated storyboard scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/panel-link/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/panel-link',
      method: 'POST',
      body: {
        storyboardId: 'storyboard-1',
        panelIndex: 999,
        linked: true,
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionPanel.update).not.toHaveBeenCalled()
  })

  it('rejects regenerate-single-image when character appearance is outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/regenerate-single-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/regenerate-single-image',
      method: 'POST',
      body: {
        type: 'character',
        id: 'character-1',
        appearanceId: 'appearance-outside-project',
        imageIndex: 0,
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(submitTaskMock).not.toHaveBeenCalled()
  })

  it('rejects regenerate-panel-image when panel is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/regenerate-panel-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/regenerate-panel-image',
      method: 'POST',
      body: {
        panelId: 'panel-outside-project',
        count: 1,
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(submitTaskMock).not.toHaveBeenCalled()
  })
})
