import { parseSpeakerVoiceMap, type SpeakerVoiceEntry } from '@/lib/voice/provider-voice-binding'

export interface SpeakerVoiceProviderIdBackfillRow {
  id: string
  speakerVoices?: string | null
}

export interface SpeakerVoiceProviderIdBackfillUpdate {
  id: string
  speakerVoices: string
}

export interface SpeakerVoiceProviderIdBackfillSummary {
  scanned: number
  unchanged: number
  updated: number
  unresolved: number
}

export interface SpeakerVoiceProviderIdBackfillPlan {
  updates: SpeakerVoiceProviderIdBackfillUpdate[]
  summary: SpeakerVoiceProviderIdBackfillSummary
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeSpeakerVoiceEntry(entry: SpeakerVoiceEntry): Record<string, unknown> {
  if (entry.provider === 'fal') {
    return {
      provider: 'fal',
      providerId: entry.providerId || 'fal',
      voiceType: entry.voiceType,
      audioUrl: entry.audioUrl,
    }
  }
  return {
    provider: entry.provider,
    providerId: entry.providerId || entry.provider,
    voiceType: entry.voiceType,
    voiceId: entry.voiceId,
    ...(entry.previewAudioUrl ? { previewAudioUrl: entry.previewAudioUrl } : {}),
  }
}

function needsProviderIdBackfill(raw: string): boolean {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return false
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false

  const record = parsed as Record<string, unknown>
  for (const value of Object.values(record)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const node = value as Record<string, unknown>
    const provider = readTrimmedString(node.provider)
    const providerId = readTrimmedString(node.providerId)
    if (!providerId) return true
    if (provider && provider.includes(':')) return true
  }
  return false
}

export function planSpeakerVoiceProviderIdBackfill(
  rows: SpeakerVoiceProviderIdBackfillRow[],
): SpeakerVoiceProviderIdBackfillPlan {
  const updates: SpeakerVoiceProviderIdBackfillUpdate[] = []
  let unchanged = 0
  let unresolved = 0

  for (const row of rows) {
    const raw = readTrimmedString(row.speakerVoices)
    if (!raw) {
      unchanged += 1
      continue
    }

    let parsedMap: Record<string, SpeakerVoiceEntry>
    try {
      parsedMap = parseSpeakerVoiceMap(raw)
    } catch {
      unresolved += 1
      continue
    }

    if (!needsProviderIdBackfill(raw)) {
      unchanged += 1
      continue
    }

    const normalized: Record<string, unknown> = {}
    for (const [speaker, entry] of Object.entries(parsedMap)) {
      normalized[speaker] = normalizeSpeakerVoiceEntry(entry)
    }

    updates.push({
      id: row.id,
      speakerVoices: JSON.stringify(normalized),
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
