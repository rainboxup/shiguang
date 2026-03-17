import { beforeEach, describe, expect, it, vi } from 'vitest'

const resolveModelSelectionOrSingleMock = vi.hoisted(() => vi.fn())
const getProviderConfigMock = vi.hoisted(() => vi.fn())
const getProviderKeyMock = vi.hoisted(() => vi.fn((providerId: string) => {
  const marker = providerId.indexOf(':')
  return marker === -1 ? providerId : providerId.slice(0, marker)
}))

vi.mock('@/lib/api-config', () => ({
  resolveModelSelectionOrSingle: resolveModelSelectionOrSingleMock,
  getProviderConfig: getProviderConfigMock,
  getProviderKey: getProviderKeyMock,
}))

vi.mock('@/lib/logging/core', () => ({
  logInfo: vi.fn(),
  logError: vi.fn(),
  createScopedLogger: vi.fn(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  })),
}))

vi.mock('@/lib/lipsync/providers/fal', () => ({
  submitFalLipSync: vi.fn(),
}))

vi.mock('@/lib/lipsync/providers/vidu', () => ({
  submitViduLipSync: vi.fn(),
}))

vi.mock('@/lib/lipsync/providers/bailian', () => ({
  submitBailianLipSync: vi.fn(),
}))

import { generateLipSync } from '@/lib/lipsync'

describe('lip-sync rainboxs submit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resolveModelSelectionOrSingleMock.mockResolvedValue({
      provider: 'openai-compatible:rainboxs',
      modelId: 'kling-identify-face',
      modelKey: 'openai-compatible:rainboxs::kling-identify-face',
      mediaType: 'lipsync',
    })
    getProviderConfigMock.mockResolvedValue({
      id: 'openai-compatible:rainboxs',
      apiKey: 'rbx-key',
      baseUrl: 'https://api.rainboxs.com/v1',
    })
  })

  it('submits Rainboxs lip-sync requests through /v1/videos', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      id: 'task-123',
      status: 'queued',
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch)

    const result = await generateLipSync(
      {
        videoUrl: 'https://cdn.example.com/base.mp4',
        audioUrl: 'https://cdn.example.com/voice.wav',
        audioDurationMs: 4000,
        videoDurationMs: 5000,
      },
      'user-1',
      'openai-compatible:rainboxs::kling-identify-face',
    )

    expect(resolveModelSelectionOrSingleMock).toHaveBeenCalledWith(
      'user-1',
      'openai-compatible:rainboxs::kling-identify-face',
      'lipsync',
    )

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit?] | undefined
    expect(call?.[0]).toBe('https://api.rainboxs.com/v1/videos')
    expect(call?.[1]?.method).toBe('POST')
    expect(call?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer rbx-key',
      'Content-Type': 'application/json',
    })

    const requestBody = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>
    expect(requestBody).toEqual({
      model: 'kling-identify-face',
      prompt: '人物口型与音频同步',
      seconds: '4',
      metadata: {
        scene_type: 'lip_sync',
        video_url: 'https://cdn.example.com/base.mp4',
        file_infos: [
          {
            type: 'Url',
            category: 'Video',
            url: 'https://cdn.example.com/base.mp4',
            reference_type: 'feature',
          },
          {
            type: 'Url',
            category: 'Audio',
            url: 'https://cdn.example.com/voice.wav',
          },
        ],
      },
    })

    const providerToken = Buffer.from('openai-compatible:rainboxs', 'utf8').toString('base64url')
    expect(result).toEqual({
      requestId: 'task-123',
      externalId: `OPENAI:VIDEO:${providerToken}:task-123`,
      async: true,
    })
  })
})
