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
  novelPromotionProject: {
    findUnique: vi.fn(async () => ({ id: 'np-project-1' })),
    findFirst: vi.fn(async () => ({ id: 'np-project-1' })),
  },
  novelPromotionCharacter: {
    findFirst: vi.fn(async () => ({ id: 'character-1', name: 'Hero' })),
    update: vi.fn(async () => ({ id: 'character-1', name: 'Updated Hero' })),
  },
  novelPromotionEpisode: {
    findFirst: vi.fn(async () => ({ id: 'episode-1', speakerVoices: '{}' })),
    update: vi.fn(async () => ({ id: 'episode-1' })),
  },
  novelPromotionVoiceLine: {
    findFirst: vi.fn(async () => ({ id: 'line-1', episodeId: 'episode-1' })),
    findMany: vi.fn(async () => []),
    update: vi.fn(async () => ({ id: 'line-1' })),
    delete: vi.fn(async () => ({ id: 'line-1' })),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

describe('api specific - project scope guard regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionProject.findUnique.mockResolvedValue({ id: 'np-project-1' })
    prismaMock.novelPromotionProject.findFirst.mockResolvedValue({ id: 'np-project-1' })
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValue({ id: 'character-1', name: 'Hero' })
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValue({ id: 'episode-1', speakerVoices: '{}' })
    prismaMock.novelPromotionVoiceLine.findFirst.mockResolvedValue({ id: 'line-1', episodeId: 'episode-1' })
  })

  it('rejects patching a character that is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character',
      method: 'PATCH',
      body: {
        characterId: 'character-outside-project',
        name: 'Intruder',
      },
    })

    const res = await mod.PATCH(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionCharacter.update).not.toHaveBeenCalled()
  })

  it('rejects reading speaker voices for an episode outside the authenticated project scope', async () => {
    prismaMock.novelPromotionEpisode.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/speaker-voice/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/speaker-voice?episodeId=episode-outside-project',
      method: 'GET',
    })

    const res = await mod.GET(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionEpisode.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'episode-outside-project',
        novelPromotionProjectId: 'np-project-1',
      },
    })
  })

  it('rejects deleting a voice line that is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionVoiceLine.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/voice-lines/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/voice-lines?lineId=line-outside-project',
      method: 'DELETE',
    })

    const res = await mod.DELETE(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.novelPromotionVoiceLine.delete).not.toHaveBeenCalled()
  })
})
