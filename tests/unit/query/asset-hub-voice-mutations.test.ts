import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  useQueryClientMock,
  useMutationMock,
  requestJsonWithErrorMock,
} = vi.hoisted(() => ({
  useQueryClientMock: vi.fn(() => ({ invalidateQueries: vi.fn() })),
  useMutationMock: vi.fn((options: unknown) => options),
  requestJsonWithErrorMock: vi.fn(),
}))

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => useQueryClientMock(),
  useMutation: (options: unknown) => useMutationMock(options),
}))

vi.mock('@/lib/query/mutations/mutation-shared', async () => {
  const actual = await vi.importActual<typeof import('@/lib/query/mutations/mutation-shared')>(
    '@/lib/query/mutations/mutation-shared',
  )
  return {
    ...actual,
    requestJsonWithError: requestJsonWithErrorMock,
  }
})

import { useSaveDesignedAssetHubVoice } from '@/lib/query/mutations/asset-hub-voice-mutations'

interface SaveAssetHubDesignedVoiceMutation {
  mutationFn: (variables: {
    voiceId: string
    voiceBase64: string
    voiceName: string
    folderId: string | null
    voicePrompt: string
    voiceType?: string | null
  }) => Promise<unknown>
}

describe('asset hub voice mutations', () => {
  beforeEach(() => {
    useQueryClientMock.mockClear()
    useMutationMock.mockClear()
    requestJsonWithErrorMock.mockReset()
    requestJsonWithErrorMock
      .mockResolvedValueOnce({ key: 'temp/audio.wav' })
      .mockResolvedValueOnce({ success: true })
  })

  it('forwards the provider-aware voiceType when saving a designed asset hub voice', async () => {
    const mutation = useSaveDesignedAssetHubVoice() as unknown as SaveAssetHubDesignedVoiceMutation

    await mutation.mutationFn({
      voiceId: 'voice-1',
      voiceBase64: 'base64-audio',
      voiceName: 'Rainboxs Voice',
      folderId: 'folder-1',
      voicePrompt: '温柔女声',
      voiceType: 'rainboxs-designed',
    })

    expect(requestJsonWithErrorMock).toHaveBeenCalledTimes(2)
    expect(requestJsonWithErrorMock).toHaveBeenNthCalledWith(
      2,
      '/api/asset-hub/voices',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Rainboxs Voice',
          description: null,
          folderId: 'folder-1',
          voiceId: 'voice-1',
          voiceType: 'rainboxs-designed',
          customVoiceUrl: 'temp/audio.wav',
          voicePrompt: '温柔女声',
          gender: null,
          language: 'zh',
        }),
      },
      '保存失败',
    )
  })
})
