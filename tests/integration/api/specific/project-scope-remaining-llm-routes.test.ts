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
  characterAppearance: {
    findFirst: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({ id: 'location-1' })),
  },
  novelPromotionEpisode: {
    findFirst: vi.fn(async () => ({ id: 'episode-1' })),
  },
}))

const maybeSubmitLLMTaskMock = vi.hoisted(() => vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 })))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/llm-observe/route-task', () => ({ maybeSubmitLLMTask: maybeSubmitLLMTaskMock }))

describe('api specific - project scope remaining llm routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.characterAppearance.findFirst.mockResolvedValue({ id: 'appearance-1' })
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({ id: 'location-1' })
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValue({ id: 'episode-1' })
  })

  it('rejects ai-modify-appearance when appearance is outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/ai-modify-appearance/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/ai-modify-appearance',
      method: 'POST',
      body: {
        characterId: 'character-1',
        appearanceId: 'appearance-outside-project',
        currentDescription: 'old appearance',
        modifyInstruction: 'add armor',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects ai-modify-location when location is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/ai-modify-location/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/ai-modify-location',
      method: 'POST',
      body: {
        locationId: 'location-outside-project',
        currentDescription: 'old location',
        modifyInstruction: 'add rain',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects clips when episode is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/clips/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/clips',
      method: 'POST',
      body: { episodeId: 'episode-outside-project' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects screenplay-conversion when episode is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/screenplay-conversion/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/screenplay-conversion',
      method: 'POST',
      body: { episodeId: 'episode-outside-project' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects script-to-storyboard-stream when episode is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/script-to-storyboard-stream/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/script-to-storyboard-stream',
      method: 'POST',
      body: { episodeId: 'episode-outside-project' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })

  it('rejects story-to-script-stream when episode is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/story-to-script-stream/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/story-to-script-stream',
      method: 'POST',
      body: {
        episodeId: 'episode-outside-project',
        content: 'story text',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })
})
