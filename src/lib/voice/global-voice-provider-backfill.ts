import { resolveStoredVoiceProviderId } from '@/lib/voice/global-voice-selection'

export interface GlobalVoiceProviderBackfillRow {
  id: string
  provider?: string | null
  voiceId?: string | null
  voiceType?: string | null
  customVoiceUrl?: string | null
}

export interface GlobalVoiceProviderBackfillUpdate {
  id: string
  provider: string
}

export interface GlobalVoiceProviderBackfillSummary {
  scanned: number
  unchanged: number
  updated: number
  unresolved: number
}

export interface GlobalVoiceProviderBackfillPlan {
  updates: GlobalVoiceProviderBackfillUpdate[]
  summary: GlobalVoiceProviderBackfillSummary
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function inferLegacyGlobalVoiceProvider(row: GlobalVoiceProviderBackfillRow): string | null {
  const explicitProvider = readTrimmedString(row.provider)
  if (explicitProvider) return explicitProvider

  const inferred = resolveStoredVoiceProviderId({
    provider: null,
    voiceType: row.voiceType ?? null,
    voiceId: row.voiceId ?? null,
    customVoiceUrl: row.customVoiceUrl ?? null,
  })

  if (!inferred) return null

  if (inferred === 'openai-compatible') {
    // Legacy rows can only be safely backfilled to the canonical provider key.
    return 'openai-compatible'
  }

  return inferred
}

export function planGlobalVoiceProviderBackfill(
  rows: GlobalVoiceProviderBackfillRow[],
): GlobalVoiceProviderBackfillPlan {
  const updates: GlobalVoiceProviderBackfillUpdate[] = []
  let unchanged = 0
  let unresolved = 0

  for (const row of rows) {
    const currentProvider = readTrimmedString(row.provider)
    if (currentProvider) {
      unchanged += 1
      continue
    }

    const nextProvider = inferLegacyGlobalVoiceProvider(row)
    if (!nextProvider) {
      unresolved += 1
      continue
    }

    updates.push({
      id: row.id,
      provider: nextProvider,
    })
  }

  return {
    updates,
    summary: {
      scanned: rows.length,
      unchanged,
      updated: updates.length,
      unresolved,
    },
  }
}
