import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.hoisted(() => ({
  requireProjectAuthLight: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
    project: { id: 'project-1', userId: 'user-1', mode: 'novel-promotion', name: 'Project 1' },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  characterAppearance: {
    findFirst: vi.fn(async () => ({ id: 'appearance-1', characterId: 'character-1', imageUrls: '[]', selectedIndex: null })),
    update: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  novelPromotionLocation: {
    findFirst: vi.fn(async () => ({ id: 'location-1', selectedImageId: null, images: [] })),
    update: vi.fn(async () => ({ id: 'location-1' })),
  },
  locationImage: {
    update: vi.fn(async () => ({ id: 'location-image-1' })),
    create: vi.fn(async () => ({ id: 'location-image-1' })),
  },
}))

const storageMock = vi.hoisted(() => ({
  uploadObject: vi.fn(async () => undefined),
  generateUniqueKey: vi.fn(() => 'key.jpg'),
}))

const fontsMock = vi.hoisted(() => ({
  initializeFonts: vi.fn(async () => undefined),
  createLabelSVG: vi.fn(async () => '<svg></svg>'),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/storage', () => storageMock)
vi.mock('@/lib/fonts', () => fontsMock)
vi.mock('@/lib/contracts/image-urls-contract', () => ({
  decodeImageUrlsFromDb: vi.fn(() => []),
  encodeImageUrls: vi.fn((value: string[]) => JSON.stringify(value)),
}))
vi.mock('sharp', () => ({
  default: vi.fn(() => {
    const chain = {
      metadata: vi.fn(async () => ({ width: 100, height: 100 })),
      extend: vi.fn(() => chain),
      composite: vi.fn(() => chain),
      jpeg: vi.fn(() => chain),
      toBuffer: vi.fn(async () => Buffer.from([1, 2, 3])),
    }
    return chain
  }),
}))

function buildMultipartRequest(fields: Record<string, string>) {
  const formData = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    formData.append(key, value)
  }
  formData.append('file', new File([new Uint8Array([1, 2, 3])], 'test.jpg', { type: 'image/jpeg' }))

  return new NextRequest('http://localhost:3000/api/novel-promotion/project-1/upload-asset-image', {
    method: 'POST',
    body: formData,
  })
}

describe('api specific - project scope upload asset image routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.characterAppearance.findFirst.mockResolvedValue({ id: 'appearance-1', characterId: 'character-1', imageUrls: '[]', selectedIndex: null })
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValue({ id: 'location-1', selectedImageId: null, images: [] })
  })

  it('rejects character uploads when appearance is outside the authenticated project scope before any upload side effect', async () => {
    prismaMock.characterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/upload-asset-image/route')
    const res = await mod.POST(
      buildMultipartRequest({
        type: 'character',
        id: 'character-outside-project',
        appearanceId: '68e81267-b6bb-4610-b4b5-8d3c5a2c64eb',
        labelText: 'label',
      }),
      { params: Promise.resolve({ projectId: 'project-1' }) },
    )
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(fontsMock.initializeFonts).not.toHaveBeenCalled()
    expect(storageMock.uploadObject).not.toHaveBeenCalled()
    expect(prismaMock.characterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects location uploads when location is outside the authenticated project scope before any upload side effect', async () => {
    prismaMock.novelPromotionLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/novel-promotion/[projectId]/upload-asset-image/route')
    const res = await mod.POST(
      buildMultipartRequest({
        type: 'location',
        id: 'location-outside-project',
        labelText: 'label',
      }),
      { params: Promise.resolve({ projectId: 'project-1' }) },
    )
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(fontsMock.initializeFonts).not.toHaveBeenCalled()
    expect(storageMock.uploadObject).not.toHaveBeenCalled()
    expect(prismaMock.locationImage.create).not.toHaveBeenCalled()
    expect(prismaMock.locationImage.update).not.toHaveBeenCalled()
    expect(prismaMock.novelPromotionLocation.update).not.toHaveBeenCalled()
  })
})
