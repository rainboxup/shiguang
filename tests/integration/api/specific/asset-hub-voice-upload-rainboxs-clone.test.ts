import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authMock = vi.hoisted(() => ({
  requireUserAuth: vi.fn(async () => ({
    session: { user: { id: 'user-1' } },
  })),
  isErrorResponse: vi.fn((value: unknown) => value instanceof Response),
}))

const prismaMock = vi.hoisted(() => ({
  userPreference: {
    findUnique: vi.fn(),
  },
  globalAssetFolder: {
    findUnique: vi.fn(async () => null),
  },
  globalVoice: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'voice-1',
      userId: 'user-1',
      folderId: data.folderId ?? null,
      name: data.name,
      description: data.description ?? null,
      voiceId: data.voiceId ?? null,
      provider: data.provider ?? null,
      voiceType: data.voiceType,
      customVoiceUrl: data.customVoiceUrl ?? null,
      voicePrompt: data.voicePrompt ?? null,
      gender: data.gender ?? null,
      language: data.language ?? 'zh',
      createdAt: new Date('2026-03-17T00:00:00.000Z'),
      updatedAt: new Date('2026-03-17T00:00:00.000Z'),
    })),
  },
}))

const apiConfigMock = vi.hoisted(() => ({
  getProviderConfig: vi.fn(async () => ({
    id: 'openai-compatible:rainboxs',
    name: 'Rainboxs',
    apiKey: 'rbx-key',
    baseUrl: 'https://api.rainboxs.com/v1',
  })),
}))

const rainboxsVoiceCloneMock = vi.hoisted(() => ({
  cloneRainboxsVoiceFromUpload: vi.fn(async () => ({
    voiceId: 'rbx_voice_001',
    previewAudioStorageKey: 'voice/storage/rainboxs-preview.wav',
    demoAudioUrl: 'https://preview.example/rainboxs.wav',
  })),
}))

const storageMock = vi.hoisted(() => ({
  generateUniqueKey: vi.fn(() => 'voices/user-1/uploaded.mp3'),
  uploadObject: vi.fn(async () => 'voice/storage/uploaded.mp3'),
  getSignedUrl: vi.fn((key: string) => `signed://${key}`),
}))

vi.mock('@/lib/api-auth', () => authMock)
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/api-config', () => apiConfigMock)
vi.mock('@/lib/providers/rainboxs-voice-clone', () => rainboxsVoiceCloneMock)
vi.mock('@/lib/storage', () => ({
  generateUniqueKey: storageMock.generateUniqueKey,
  uploadObject: storageMock.uploadObject,
  getSignedUrl: storageMock.getSignedUrl,
}))

function buildMultipartRequest(params: {
  name: string
  fileName?: string
  contentType?: string
}) {
  const formData = new FormData()
  formData.append('name', params.name)
  formData.append(
    'file',
    new File([new Uint8Array([1, 2, 3, 4])], params.fileName || 'voice.wav', {
      type: params.contentType || 'audio/wav',
    }),
  )
  return new NextRequest('http://localhost:3000/api/asset-hub/voices/upload', {
    method: 'POST',
    body: formData,
  })
}

describe('api specific - asset hub voice upload rainboxs clone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.globalAssetFolder.findUnique.mockResolvedValue(null)
  })

  it('routes uploads to rainboxs voice clone when voiceDesignModel selects rainboxs', async () => {
    prismaMock.userPreference.findUnique.mockResolvedValue({
      voiceDesignModel: 'openai-compatible:rainboxs::Voice Cloning',
      audioModel: 'openai-compatible:rainboxs::speech-2.8-turbo',
    })

    const mod = await import('@/app/api/asset-hub/voices/upload/route')
    const res = await mod.POST(
      buildMultipartRequest({ name: 'Rainboxs Clone' }),
      { params: Promise.resolve({}) },
    )

    expect(res.status).toBe(200)
    expect(apiConfigMock.getProviderConfig).toHaveBeenCalledWith('user-1', 'openai-compatible:rainboxs')
    expect(rainboxsVoiceCloneMock.cloneRainboxsVoiceFromUpload).toHaveBeenCalledWith(expect.objectContaining({
      apiKey: 'rbx-key',
      baseUrl: 'https://api.rainboxs.com/v1',
      modelId: 'speech-2.8-turbo',
      userId: 'user-1',
      voiceName: 'Rainboxs Clone',
    }))
    expect(prismaMock.globalVoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        name: 'Rainboxs Clone',
        provider: 'openai-compatible:rainboxs',
        voiceId: 'rbx_voice_001',
        voiceType: 'rainboxs-designed',
        customVoiceUrl: 'voice/storage/rainboxs-preview.wav',
      }),
    }))
    expect(storageMock.uploadObject).not.toHaveBeenCalled()

    const body = await res.json() as {
      success: boolean
      voice: { provider: string | null; voiceType: string; voiceId: string | null; customVoiceUrl: string | null }
    }
    expect(body.success).toBe(true)
    expect(body.voice.provider).toBe('openai-compatible:rainboxs')
    expect(body.voice.voiceType).toBe('rainboxs-designed')
    expect(body.voice.voiceId).toBe('rbx_voice_001')
    expect(body.voice.customVoiceUrl).toBe('signed://voice/storage/rainboxs-preview.wav')
  })

  it('keeps the legacy raw-upload behavior when voiceDesignModel is not rainboxs', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1763452800000)
    prismaMock.userPreference.findUnique.mockResolvedValue({
      voiceDesignModel: 'bailian::qwen-voice-design',
      audioModel: 'bailian::qwen3-tts-vd-2026-01-26',
    })

    const mod = await import('@/app/api/asset-hub/voices/upload/route')
    const res = await mod.POST(
      buildMultipartRequest({
        name: 'Uploaded Voice',
        fileName: 'uploaded.mp3',
        contentType: 'audio/mpeg',
      }),
      { params: Promise.resolve({}) },
    )

    expect(res.status).toBe(200)
    expect(rainboxsVoiceCloneMock.cloneRainboxsVoiceFromUpload).not.toHaveBeenCalled()
    expect(storageMock.generateUniqueKey).toHaveBeenCalledWith('voices/user-1/1763452800000', 'mp3')
    expect(storageMock.uploadObject).toHaveBeenCalledTimes(1)
    expect(prismaMock.globalVoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        name: 'Uploaded Voice',
        provider: 'fal',
        voiceId: null,
        voiceType: 'uploaded',
        customVoiceUrl: 'voice/storage/uploaded.mp3',
      }),
    }))

    const body = await res.json() as {
      voice: { provider: string | null; voiceType: string; voiceId: string | null; customVoiceUrl: string | null }
    }
    expect(body.voice.provider).toBe('fal')
    expect(body.voice.voiceType).toBe('uploaded')
    expect(body.voice.voiceId).toBeNull()
    expect(body.voice.customVoiceUrl).toBe('signed://voice/storage/uploaded.mp3')
  })
})
