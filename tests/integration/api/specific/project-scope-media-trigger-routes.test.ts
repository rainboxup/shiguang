import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireProjectAuthLight: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion', name: 'Project 1' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  userPreference: {
    findUnique: vi.fn(async () => ({ lipSyncModel: 'fal::fal-ai/kling-video/lipsync/audio-to-video' })),
  },
  novelPromotionPanel: {
    findFirst: vi.fn(async () => ({ id: 'panel-1' })),
  },
  novelPromotionVoiceLine: {
    findFirst: vi.fn(async () => ({ id: 'line-1' })),
  },
  characterAppearance: {
    findFirst: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  locationImage: {
    findFirst: vi.fn(async () => ({ id: 'location-image-1' })),
  },
  novelPromotionCharacter: {
    findFirst: vi.fn(async () => ({ id: 'character-1' })),
  },
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({ id: 'location-1', name: 'Loc', summary: 'Loc summary' })),
  },
  novelPromotionStoryboard: {
    findFirst: vi.fn(async () => ({ id: 'storyboard-1' })),
  },
  novelPromotionEpisode: {
    findFirst: vi.fn(async () => ({ id: 'episode-1' })),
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
vi.mock('@/lib/task/has-output', () => ({
  hasPanelImageOutput: vi.fn(async () => false),
  hasPanelVideoOutput: vi.fn(async () => false),
  hasPanelLipSyncOutput: vi.fn(async () => false),
  hasCharacterAppearanceOutput: vi.fn(async () => false),
  hasLocationImageOutput: vi.fn(async () => false),
}))
vi.mock('@/lib/config-service', () => ({
  getProjectModelConfig: vi.fn(async () => ({ editModel: 'fal::img', analysisModel: 'openai::analysis' })),
  buildImageBillingPayload: vi.fn(async ({ basePayload }) => basePayload),
}))
vi.mock('@/lib/billing', () => ({
  buildDefaultTaskBillingInfo: vi.fn(() => ({ mode: 'default' })),
}))
vi.mock('@/lib/task/ui-payload', () => ({
  withTaskUiPayload: vi.fn((payload) => payload),
}))
vi.mock('@/lib/media/outbound-image', () => ({
  sanitizeImageInputsForTaskPayload: vi.fn(() => ({ normalized: [], issues: [] })),
}))
vi.mock('@/lib/model-config-contract', () => ({
  composeModelKey: vi.fn((_provider: string, modelId: string) => `fal::${modelId}`),
  parseModelKeyStrict: vi.fn((value: string) => ({ modelKey: value, provider: 'fal', modelId: value.split('::').at(-1) || value })),
}))

describe('api specific - project scope media trigger routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.userPreference.findUnique.mockResolvedValue({ lipSyncModel: 'fal::fal-ai/kling-video/lipsync/audio-to-video' })
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValue({ id: 'panel-1' })
    prismaMock.novelPromotionVoiceLine.findFirst.mockResolvedValue({ id: 'line-1' })
    prismaMock.characterAppearance.findFirst.mockResolvedValue({ id: 'appearance-1' })
    prismaMock.locationImage.findFirst.mockResolvedValue({ id: 'location-image-1' })
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValue({ id: 'character-1' })
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({ id: 'location-1', name: 'Loc', summary: 'Loc summary' })
    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValue({ id: 'storyboard-1' })
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValue({ id: 'episode-1' })
  })

  it('rejects modify-storyboard-image when storyboard/panel is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/modify-storyboard-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/modify-storyboard-image',
      method: 'POST',
      body: {
        storyboardId: 'storyboard-outside-project',
        panelIndex: 0,
        modifyPrompt: 'change it',
        locale: 'zh',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
    expect(submitTaskMock).not.toHaveBeenCalled()
  })

  it('rejects analyze-shot-variants when panel is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/analyze-shot-variants/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/analyze-shot-variants',
      method: 'POST',
      body: {
        panelId: 'panel-outside-project',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects video-proxy when the requested video key is not owned by the authenticated project', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/video-proxy/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/video-proxy?key=video/outside-project.mp4',
      method: 'GET',
    })

    const res = await mod.GET(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
  })

  it('rejects lip-sync when voice line is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionVoiceLine.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/lip-sync/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/lip-sync',
      method: 'POST',
      body: {
        storyboardId: 'storyboard-1',
        panelIndex: 0,
        voiceLineId: 'line-outside-project',
        lipSyncModel: 'fal::fal-ai/kling-video/lipsync/audio-to-video',
        locale: 'zh',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
    expect(submitTaskMock).not.toHaveBeenCalled()
  })

  it('rejects regenerate-storyboard-text when storyboard is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/regenerate-storyboard-text/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/regenerate-storyboard-text',
      method: 'POST',
      body: {
        storyboardId: 'storyboard-outside-project',
        locale: 'zh',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
    expect(submitTaskMock).not.toHaveBeenCalled()
  })

  it('rejects generate-image for location when the location is outside the authenticated project scope even with imageIndex', async () => {
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/generate-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/generate-image',
      method: 'POST',
      body: {
        type: 'location',
        id: 'location-outside-project',
        imageIndex: 0,
        count: 1,
        locale: 'zh',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    expect(res.status).toBe(404)
    expect(submitTaskMock).not.toHaveBeenCalled()
  })
})
