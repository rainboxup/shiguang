import { beforeEach, describe, expect, it, vi } from 'vitest'

const resolveConfigMock = vi.hoisted(() => vi.fn(async () => ({
  providerId: 'openai-compatible:rainboxs',
  baseUrl: 'https://api.rainboxs.com/v1',
  apiKey: 'rbx-key',
})))

vi.mock('@/lib/model-gateway/openai-compat/common', () => ({
  resolveOpenAICompatClientConfig: resolveConfigMock,
}))

import { generateVideoViaOpenAICompatTemplate } from '@/lib/model-gateway/openai-compat/template-video'

describe('openai-compat template video - rainboxs gateway', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits Rainboxs video requests to /v1/videos with documented JSON body', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      id: 'task_123',
      status: 'queued',
    }), { status: 200 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const result = await generateVideoViaOpenAICompatTemplate({
      userId: 'user-1',
      providerId: 'openai-compatible:rainboxs',
      modelId: 'kling-3.0-omni-1080p-ref-audio',
      modelKey: 'openai-compatible:rainboxs::kling-3.0-omni-1080p-ref-audio',
      imageUrl: 'https://example.com/seed.png',
      prompt: '人物在暗色空间中开口说话',
      profile: 'openai-compatible',
      options: {
        duration: 5,
        resolution: '1080P',
        aspectRatio: '9:16',
        generateAudio: true,
      },
      template: null as never,
    })

    expect(result.success).toBe(true)
    expect(result.async).toBe(true)

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit?] | undefined
    expect(call?.[0]).toBe('https://api.rainboxs.com/v1/videos')
    expect(call?.[1]?.method).toBe('POST')
    expect(call?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer rbx-key',
      'Content-Type': 'application/json',
    })

    const requestBody = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>
    expect(requestBody).toEqual({
      model: 'kling-3.0-omni-1080p-ref-audio',
      prompt: '人物在暗色空间中开口说话',
      image: 'https://example.com/seed.png',
      seconds: '5',
      metadata: {
        output_config: {
          duration: 5,
          resolution: '1080P',
          aspect_ratio: '9:16',
          audio_generation: 'Enabled',
        },
      },
    })
  })
})
