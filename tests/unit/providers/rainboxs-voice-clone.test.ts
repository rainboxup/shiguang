import { beforeEach, describe, expect, it, vi } from 'vitest'

const storageMock = vi.hoisted(() => ({
  generateUniqueKey: vi.fn(() => 'voices/user-1/rainboxs-clone-preview.wav'),
  uploadObject: vi.fn(async () => 'voice/storage/rainboxs-clone-preview.wav'),
}))

vi.mock('@/lib/storage', () => ({
  generateUniqueKey: storageMock.generateUniqueKey,
  uploadObject: storageMock.uploadObject,
}))

import { cloneRainboxsVoiceFromUpload } from '@/lib/providers/rainboxs-voice-clone'

describe('rainboxs voice clone provider', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    storageMock.generateUniqueKey.mockClear()
    storageMock.uploadObject.mockClear()
  })

  it('uploads clone audio and optional prompt audio, creates a cloned voice, and stores preview audio', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/v1/files/upload')) {
        const body = init?.body
        if (!(body instanceof FormData)) {
          throw new Error('expected multipart form data body')
        }
        const purpose = body.get('purpose')
        if (purpose === 'voice_clone') {
          return new Response(JSON.stringify({
            file: { file_id: 371543828619370 },
            base_resp: { status_code: 0, status_msg: 'success' },
          }), { status: 200 })
        }
        if (purpose === 'prompt_audio') {
          return new Response(JSON.stringify({
            file: { file_id: 987654321 },
            base_resp: { status_code: 0, status_msg: 'success' },
          }), { status: 200 })
        }
      }

      if (url.endsWith('/v1/voice_clone')) {
        return new Response(JSON.stringify({
          demo_audio: 'https://preview.example/audio.wav',
          base_resp: { status_code: 0, status_msg: 'success' },
        }), { status: 200 })
      }

      if (url === 'https://preview.example/audio.wav') {
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { 'content-type': 'audio/wav' },
        })
      }

      return new Response('not-found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch)

    const result = await cloneRainboxsVoiceFromUpload({
      apiKey: 'rbx-key',
      baseUrl: 'https://api.rainboxs.com/v1',
      modelId: 'speech-2.8-turbo',
      sourceFile: new File([new Uint8Array([11, 12, 13])], 'voice_clone.wav', { type: 'audio/wav' }),
      promptFile: new File([new Uint8Array([21, 22, 23])], 'prompt_audio.wav', { type: 'audio/wav' }),
      promptText: '你好，这是示例音频',
      previewText: '你好，我是新音色',
      userId: 'user-1',
      voiceId: 'rbxvoice_001',
    })

    expect(fetchMock).toHaveBeenCalledTimes(4)

    const firstUploadCall = fetchMock.mock.calls[0] as [RequestInfo | URL, RequestInit | undefined]
    expect(String(firstUploadCall[0])).toBe('https://api.rainboxs.com/v1/files/upload')
    expect((firstUploadCall[1]?.body as FormData).get('model')).toBe('voice_clone_upload')
    expect((firstUploadCall[1]?.body as FormData).get('purpose')).toBe('voice_clone')

    const secondUploadCall = fetchMock.mock.calls[1] as [RequestInfo | URL, RequestInit | undefined]
    expect((secondUploadCall[1]?.body as FormData).get('purpose')).toBe('prompt_audio')

    const cloneCall = fetchMock.mock.calls[2] as [RequestInfo | URL, RequestInit | undefined]
    expect(String(cloneCall[0])).toBe('https://api.rainboxs.com/v1/voice_clone')
    expect(cloneCall[1]?.headers).toEqual(expect.objectContaining({
      Authorization: 'Bearer rbx-key',
      'Content-Type': 'application/json',
    }))
    expect(JSON.parse(String(cloneCall[1]?.body))).toEqual({
      model: 'speech-2.8-turbo',
      file_id: 371543828619370,
      voice_id: 'rbxvoice_001',
      clone_prompt: {
        prompt_audio: 987654321,
        prompt_text: '你好，这是示例音频',
      },
      text: '你好，我是新音色',
      language_boost: 'auto',
    })

    expect(storageMock.generateUniqueKey).toHaveBeenCalledWith('voices/user-1/rainboxs-clone', 'wav')
    expect(storageMock.uploadObject).toHaveBeenCalledWith(
      Buffer.from([1, 2, 3, 4]),
      'voices/user-1/rainboxs-clone-preview.wav',
      1,
      'audio/wav',
    )
    expect(result).toEqual({
      voiceId: 'rbxvoice_001',
      previewAudioStorageKey: 'voice/storage/rainboxs-clone-preview.wav',
      demoAudioUrl: 'https://preview.example/audio.wav',
    })
  })

  it('throws explicit errors when rainboxs voice clone returns a non-zero base_resp status', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/v1/files/upload')) {
        return new Response(JSON.stringify({
          file: { file_id: 371543828619370 },
          base_resp: { status_code: 0, status_msg: 'success' },
        }), { status: 200 })
      }
      if (url.endsWith('/v1/voice_clone')) {
        return new Response(JSON.stringify({
          base_resp: { status_code: 1007, status_msg: 'voice_id duplicated' },
        }), { status: 200 })
      }
      return new Response('not-found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch)

    await expect(cloneRainboxsVoiceFromUpload({
      apiKey: 'rbx-key',
      baseUrl: 'https://api.rainboxs.com/v1',
      modelId: 'speech-2.8-turbo',
      sourceFile: new File([new Uint8Array([11, 12, 13])], 'voice_clone.wav', { type: 'audio/wav' }),
      userId: 'user-1',
      voiceId: 'rbxvoice_duplicated',
    })).rejects.toThrow('RAINBOXS_VOICE_CLONE_FAILED(1007): voice_id duplicated')

    expect(storageMock.uploadObject).not.toHaveBeenCalled()
  })
})
