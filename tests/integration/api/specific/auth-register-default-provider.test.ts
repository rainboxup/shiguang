import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMockRequest } from '../../../helpers/request'

const bcryptHashMock = vi.hoisted(() => vi.fn(async () => 'hashed-password'))
const logAuthActionMock = vi.hoisted(() => vi.fn())

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    create: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  },
  userBalance: {
    create: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  },
  userPreference: {
    upsert: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  },
  $transaction: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}))

const checkRateLimitMock = vi.hoisted(() => vi.fn(async () => ({ limited: false })))
const getClientIpMock = vi.hoisted(() => vi.fn(() => '127.0.0.1'))

vi.mock('bcryptjs', () => ({
  default: {
    hash: bcryptHashMock,
  },
}))

vi.mock('@/lib/logging/semantic', () => ({
  logAuthAction: logAuthActionMock,
}))

vi.mock('@/lib/prisma', () => ({
  prisma: prismaMock,
}))

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: checkRateLimitMock,
  getClientIp: getClientIpMock,
  AUTH_REGISTER_LIMIT: { windowMs: 60_000, max: 5 },
}))

describe('api specific - auth register', () => {
  const originalRainboxsApiKey = process.env.RAINBOXS_API_KEY
  const originalRainboxsBaseUrl = process.env.RAINBOXS_BASE_URL

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()

    process.env.RAINBOXS_API_KEY = 'sk-rainboxs-default-key'
    process.env.RAINBOXS_BASE_URL = 'https://api.rainboxs.com/v1'

    prismaMock.user.findUnique.mockResolvedValue(null)
    prismaMock.user.create.mockResolvedValue({ id: 'user-1', name: 'alice' })
    prismaMock.userBalance.create.mockResolvedValue({ id: 'balance-1' })
    prismaMock.userPreference.upsert.mockResolvedValue({ id: 'pref-1' })
    prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof prismaMock) => Promise<unknown>) => {
      return await callback(prismaMock)
    })
  })

  it('does not auto-seed a Rainboxs provider for new users even when a global env key exists', async () => {
    const route = await import('@/app/api/auth/register/route')

    const req = buildMockRequest({
      path: '/api/auth/register',
      method: 'POST',
      body: {
        name: 'alice',
        password: '123456',
      },
    })

    const res = await route.POST(req)
    const payload = await res.json()

    expect(res.status).toBe(201)
    expect(payload.user).toMatchObject({ id: 'user-1', name: 'alice' })
    expect(prismaMock.user.findUnique).toHaveBeenCalledTimes(1)
    expect(prismaMock.user.create).toHaveBeenCalledTimes(1)
    expect(prismaMock.userBalance.create).toHaveBeenCalledTimes(1)
    expect(prismaMock.userPreference.upsert).not.toHaveBeenCalled()
  })

  afterAll(() => {
    if (originalRainboxsApiKey === undefined) {
      delete process.env.RAINBOXS_API_KEY
    } else {
      process.env.RAINBOXS_API_KEY = originalRainboxsApiKey
    }

    if (originalRainboxsBaseUrl === undefined) {
      delete process.env.RAINBOXS_BASE_URL
    } else {
      process.env.RAINBOXS_BASE_URL = originalRainboxsBaseUrl
    }
  })
})
