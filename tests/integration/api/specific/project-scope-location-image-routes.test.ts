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
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({
      id: 'location-1',
      name: 'Location 1',
      images: [{ id: 'img-1', imageIndex: 0, imageUrl: 'location-1.png' }],
    })),
    update: vi.fn(async () => ({ id: 'location-1' })),
  },
  locationImage: {
    updateMany: vi.fn(async () => ({ count: 1 })),
    update: vi.fn(async () => ({ id: 'img-1', imageUrl: 'location-1.png' })),
  },
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => ({
  getSignedUrl: vi.fn((key: string) => `https://signed.example/${key}`),
}))

describe('api specific - project scope location image routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({
      id: 'location-1',
      name: 'Location 1',
      images: [{ id: 'img-1', imageIndex: 0, imageUrl: 'location-1.png' }],
    })
  })

  it('rejects selecting a location image outside the authenticated project scope', async () => {
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/select-location-image/route')
    const req = buildMockRequest({
      path: '/api/novel-promotion/project-1/select-location-image',
      method: 'POST',
      body: { locationId: 'location-outside-project', selectedIndex: 0 },
    })

    const res = await mod.POST(req, { params: Promise.resolve({ projectId: 'project-1' }) })
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(prismaMock.locationImage.updateMany).not.toHaveBeenCalled()
    expect(prismaMock.locationImage.update).not.toHaveBeenCalled()
    expect(prismaMock.novelPromotionLocation.update).not.toHaveBeenCalled()
  })
})
