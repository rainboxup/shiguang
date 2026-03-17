import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const authMock = vi.hoisted(() => ({
  requireProjectAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion', name: 'Project 1' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  novelPromotionCharacter: {
    findFirst: vi.fn(async () => ({ id: 'character-1' })),
  },
}))

const maybeSubmitLLMTaskMock = vi.hoisted(() => vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 })))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/llm-observe/route-task', () => ({ maybeSubmitLLMTask: maybeSubmitLLMTaskMock }))

describe('api specific - project scope character profile routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValue({ id: 'character-1' })
  })

  it('rejects character-profile confirm when character is outside the authenticated project scope', async () => {
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character-profile/confirm/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character-profile/confirm',
      method: 'POST',
      body: { characterId: 'character-outside-project' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(maybeSubmitLLMTaskMock).not.toHaveBeenCalled()
  })
})
