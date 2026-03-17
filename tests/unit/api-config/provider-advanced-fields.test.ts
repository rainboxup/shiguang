import { describe, expect, it } from 'vitest'
import { getAddableModelTypesForProvider } from '@/app/[locale]/profile/components/api-config/provider-card/ProviderAdvancedFields'

describe('provider advanced fields', () => {
  it('allows openai-compatible providers to expose the audio tab for rainboxs speech and voice defaults', () => {
    expect(getAddableModelTypesForProvider('openai-compatible:rainboxs')).toEqual([
      'llm',
      'image',
      'video',
      'audio',
    ])
  })
})
