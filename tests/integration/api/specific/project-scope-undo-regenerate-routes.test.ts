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
  characterAppearance: {
    findFirst: vi.fn(async () => ({
      id: 'appearance-1',
      imageUrl: 'current.png',
      imageUrls: '["current.png"]',
      previousImageUrl: 'prev.png',
      previousImageUrls: '["prev.png"]',
      description: 'desc',
      descriptions: '["desc"]',
      previousDescription: 'prev desc',
      previousDescriptions: '["prev desc"]',
    })),
    update: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({
      id: 'location-1',
      images: [{ id: 'img-1', imageUrl: 'current.png', previousImageUrl: 'prev.png', description: 'desc', previousDescription: 'prev desc' }],
    })),
  },
  novelPromotionPanel: {
    findFirst: vi.fn(async () => ({
      id: 'panel-1',
      imageUrl: 'current.png',
      previousImageUrl: 'prev.png',
    })),
    update: vi.fn(async () => ({ id: 'panel-1' })),
  },
  locationImage: {
    update: vi.fn(async () => ({ id: 'img-1' })),
  },
  $transaction: vi.fn(async (fn: (tx: typeof prismaMock) => Promise<unknown>) => await fn(prismaMock)),
}))

const storageMock = vi.hoisted(() => ({
  deleteObject: vi.fn(async () => undefined),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => storageMock)
vi.mock('@/lib/media/service', () => ({
  resolveStorageKeyFromMediaValue: vi.fn(async (value: string) => value),
}))
vi.mock('@/lib/contracts/image-urls-contract', () => ({
  decodeImageUrlsFromDb: vi.fn((value: string | null) => {
    if (!value) return []
    try { return JSON.parse(value) } catch { return [] }
  }),
  encodeImageUrls: vi.fn((value: string[]) => JSON.stringify(value)),
}))

describe('api specific - project scope undo regenerate routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.characterAppearance.findFirst.mockResolvedValue({
      id: 'appearance-1',
      imageUrl: 'current.png',
      imageUrls: '["current.png"]',
      previousImageUrl: 'prev.png',
      previousImageUrls: '["prev.png"]',
      description: 'desc',
      descriptions: '["desc"]',
      previousDescription: 'prev desc',
      previousDescriptions: '["prev desc"]',
    })
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({
      id: 'location-1',
      images: [{ id: 'img-1', imageUrl: 'current.png', previousImageUrl: 'prev.png', description: 'desc', previousDescription: 'prev desc' }],
    })
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValue({
      id: 'panel-1',
      imageUrl: 'current.png',
      previousImageUrl: 'prev.png',
    })
  })

  it('rejects undoing character regenerate outside the authenticated project scope', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/undo-regenerate/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/undo-regenerate',
      method: 'POST',
      body: { type: 'character', id: 'character-outside', appearanceId: '68e81267-b6bb-4610-b4b5-8d3c5a2c64eb' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(storageMock.deleteObject).not.toHaveBeenCalled()
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects undoing location regenerate outside the authenticated project scope', async () => {
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/undo-regenerate/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/undo-regenerate',
      method: 'POST',
      body: { type: 'location', id: 'location-outside' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(storageMock.deleteObject).not.toHaveBeenCalled()
    expect(prismaMock.locationImage.update).not.toHaveBeenCalled()
  })

  it('rejects undoing panel regenerate outside the authenticated project scope', async () => {
    prismaMock.novelPromotionPanel.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/undo-regenerate/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/undo-regenerate',
      method: 'POST',
      body: { type: 'panel', id: 'panel-outside' },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(storageMock.deleteObject).not.toHaveBeenCalled()
    expect(prismaMock.novelPromotionPanel.update).not.toHaveBeenCalled()
  })
})
