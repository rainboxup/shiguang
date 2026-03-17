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
  novelPromotionPanel: {
    findFirst: vi.fn(async () => ({ id: 'panel-1', storyboardId: 'storyboard-1', panelIndex: 0 })),
    delete: vi.fn(async () => ({ id: 'panel-1' })),
    findMany: vi.fn(async () => []),
    updateMany: vi.fn(async () => ({ count: 0 })),
    update: vi.fn(async () => ({ id: 'panel-1' })),
  },
  novelPromotionStoryboard: {
    findFirst: vi.fn(async () => ({ id: 'storyboard-1', panels: [], episode: { novelPromotionProject: { projectId: 'project-1' } } })),
    update: vi.fn(async () => ({ id: 'storyboard-1' })),
  },
  novelPromotionClip: {
    findFirst: vi.fn(async () => ({ id: 'clip-1' })),
    update: vi.fn(async () => ({ id: 'clip-1' })),
  },
  novelPromotionEpisode: {
    findFirst: vi.fn(async () => ({ id: 'episode-1' })),
  },
  novelPromotionShot: {
    findFirst: vi.fn(async () => ({ id: 'shot-1' })),
    update: vi.fn(async () => ({ id: 'shot-1' })),
  },
  videoEditorProject: {
    delete: vi.fn(async () => ({ id: 'editor-1' })),
  },
  $transaction: vi.fn(async (fn: (tx: typeof prismaMock) => Promise<unknown>) => await fn(prismaMock)),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

describe('api specific - project scope panel routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValue({ id: 'panel-1', storyboardId: 'storyboard-1', panelIndex: 0 })
    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValue({
      id: 'storyboard-1',
      panels: [],
      episode: { novelPromotionProject: { projectId: 'project-1' } },
    })
    prismaMock.novelPromotionClip.findFirst.mockResolvedValue({ id: 'clip-1' })
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValue({ id: 'episode-1' })
    prismaMock.novelPromotionShot.findFirst.mockResolvedValue({ id: 'shot-1' })
  })

  it('rejects deleting a panel outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/panel/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/panel?panelId=panel-outside-project',
      method: 'DELETE',
    })

    const res = await mod.DELETE(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionPanel.delete).not.toHaveBeenCalled()
  })

  it('rejects updating a clip outside the authenticated project scope', async () => {
    prismaMock.novelPromotionClip.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/clips/[clipId]/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/clips/clip-outside-project',
      method: 'PATCH',
      body: { content: 'bad write' },
    })

    const res = await mod.PATCH(req, { params: Promise.resolve({ projectId: 'project-1', clipId: 'clip-outside-project' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionClip.update).not.toHaveBeenCalled()
  })

  it('rejects deleting an editor project for an episode outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/editor/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/editor?episodeId=episode-outside-project',
      method: 'DELETE',
    })

    const res = await mod.DELETE(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.videoEditorProject.delete).not.toHaveBeenCalled()
  })

  it('rejects updating a shot prompt outside the authenticated project scope', async () => {
    prismaMock.novelPromotionShot.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/update-prompt/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/update-prompt',
      method: 'POST',
      body: {
        shotId: 'shot-outside-project',
        field: 'imagePrompt',
        value: 'bad write',
      },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionShot.update).not.toHaveBeenCalled()
  })
})
