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
  novelPromotionCharacter: {
    findFirst: vi.fn(async () => ({ id: 'character-1', appearances: [] })),
  },
  characterAppearance: {
    findFirst: vi.fn(async () => ({
      id: 'appearance-1',
      characterId: 'character-1',
      character: { id: 'character-1', name: 'Character 1' },
      descriptions: '[]',
      description: 'desc',
      imageUrls: '[]',
      selectedIndex: 0,
      changeReason: 'default',
      appearanceIndex: 0,
    })),
    create: vi.fn(async () => ({ id: 'appearance-created' })),
    update: vi.fn(async () => ({ id: 'appearance-1' })),
    delete: vi.fn(async () => ({ id: 'appearance-1' })),
    count: vi.fn(async () => 2),
    findMany: vi.fn(async () => []),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => ({
  deleteObject: vi.fn(async () => undefined),
  getSignedUrl: vi.fn((key: string) => `https://signed.example/${key}`),
}))
vi.mock('@/lib/media/service', () => ({
  resolveStorageKeyFromMediaValue: vi.fn(async (value: string) => value),
}))
vi.mock('@/lib/contracts/image-urls-contract', () => ({
  decodeImageUrlsFromDb: vi.fn(() => []),
  encodeImageUrls: vi.fn((value: string[]) => JSON.stringify(value)),
}))

describe('api specific - project scope character appearance routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValue({ id: 'character-1', appearances: [] })
    prismaMock.characterAppearance.findFirst.mockResolvedValue({
      id: 'appearance-1',
      characterId: 'character-1',
      character: { id: 'character-1', name: 'Character 1' },
      descriptions: '[]',
      description: 'desc',
      imageUrls: '[]',
      selectedIndex: 0,
      changeReason: 'default',
      appearanceIndex: 0,
    })
    prismaMock.characterAppearance.count.mockResolvedValue(2)
    prismaMock.characterAppearance.findMany.mockResolvedValue([])
  })

  it('rejects creating an appearance for a character outside the authenticated project scope', async () => {
    prismaMock.novelPromotionCharacter.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character/appearance/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character/appearance',
      method: 'POST',
      body: { characterId: 'character-outside-project', changeReason: 'new', description: 'desc' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.create).not.toHaveBeenCalled()
  })

  it('rejects patching an appearance outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character/appearance/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character/appearance',
      method: 'PATCH',
      body: { characterId: 'character-1', appearanceId: 'appearance-outside-project', description: 'desc' },
    })

    const res = await mod.PATCH(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects deleting an appearance outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character/appearance/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character/appearance?characterId=character-1&appearanceId=appearance-outside-project',
      method: 'DELETE',
    })

    const res = await mod.DELETE(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.delete).not.toHaveBeenCalled()
  })

  it('rejects selecting a character image outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/select-character-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/select-character-image',
      method: 'POST',
      body: { characterId: 'character-1', appearanceId: 'appearance-outside-project', selectedIndex: 0 },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects updating appearance descriptions outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/update-appearance/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/update-appearance',
      method: 'POST',
      body: { characterId: 'character-1', appearanceId: 'appearance-outside-project', newDescription: 'updated desc' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects confirming a character selection outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/character/confirm-selection/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/character/confirm-selection',
      method: 'POST',
      body: { characterId: 'character-1', appearanceId: 'appearance-outside-project' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })
})
