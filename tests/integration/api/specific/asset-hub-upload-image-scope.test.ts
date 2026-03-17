import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  globalCharacterAppearance: {
    findFirst: vi.fn(async () => ({ id: 'appearance-1', imageUrl: null, imageUrls: '[]', previousImageUrl: null, previousImageUrls: null, selectedIndex: null })),
    update: vi.fn(async () => ({ id: 'appearance-1' })),
  },
  globalLocation: {
    findFirst: vi.fn(async () => ({ id: 'location-1', images: [] })),
  },
  globalLocationImage: {
    update: vi.fn(async () => ({ id: 'img-1' })),
    create: vi.fn(async () => ({ id: 'img-1' })),
  },
}))

const storageMock = vi.hoisted(() => ({
  generateUniqueKey: vi.fn(() => 'asset-hub-upload.jpg'),
  uploadObject: vi.fn(async () => undefined),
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
  return new NextRequest('http://localhost:3000/api/asset-hub/upload-image', {
    method: 'POST',
    body: formData,
  })
}

describe('api specific - asset hub upload image scope', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.globalCharacterAppearance.findFirst.mockResolvedValue({ id: 'appearance-1', imageUrl: null, imageUrls: '[]', previousImageUrl: null, previousImageUrls: null, selectedIndex: null })
    prismaMock.globalLocation.findFirst.mockResolvedValue({ id: 'location-1', images: [] })
  })

  it('rejects character uploads outside user scope before any upload side effect', async () => {
    prismaMock.globalCharacterAppearance.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/asset-hub/upload-image/route')
    const res = await mod.POST(
      buildMultipartRequest({
        type: 'character',
        id: 'character-outside-user',
        appearanceIndex: '0',
        labelText: 'label',
      }),
      {} as never,
    )
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(fontsMock.initializeFonts).not.toHaveBeenCalled()
    expect(storageMock.uploadObject).not.toHaveBeenCalled()
    expect(prismaMock.globalCharacterAppearance.update).not.toHaveBeenCalled()
  })

  it('rejects location uploads outside user scope before any upload side effect', async () => {
    prismaMock.globalLocation.findFirst.mockResolvedValueOnce(null as never)

    const mod = await import('@/app/api/asset-hub/upload-image/route')
    const res = await mod.POST(
      buildMultipartRequest({
        type: 'location',
        id: 'location-outside-user',
        labelText: 'label',
      }),
      {} as never,
    )
    const body = await res.json()

    expect(res.status).toBe(404)
    expect(body.error?.code).toBe('NOT_FOUND')
    expect(fontsMock.initializeFonts).not.toHaveBeenCalled()
    expect(storageMock.uploadObject).not.toHaveBeenCalled()
    expect(prismaMock.globalLocationImage.update).not.toHaveBeenCalled()
    expect(prismaMock.globalLocationImage.create).not.toHaveBeenCalled()
  })
})
