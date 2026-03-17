import { getProviderConfig, getProviderKey } from '@/lib/api-config'
import { prisma } from '@/lib/prisma'
import { deleteBailianVoice } from '@/lib/providers/bailian/voice-manage'

export type ManagedVoiceProvider = 'bailian' | 'openai-compatible'

export interface ManagedVoiceBinding {
  provider?: string | null
  voiceProvider?: string | null
  voiceId?: string | null
  voiceType?: string | null
}

export interface ManagedVoiceRef {
  provider: ManagedVoiceProvider
  voiceId: string
}

interface CleanupReferenceScope {
  userId: string
  excludeProjectId?: string
  excludeNovelCharacterId?: string
  excludeGlobalCharacterId?: string
  excludeGlobalVoiceId?: string
}

export interface ManagedVoiceCleanupResult {
  requestedVoiceRefs: ManagedVoiceRef[]
  skippedReferencedVoiceRefs: ManagedVoiceRef[]
  skippedUnsupportedVoiceRefs: ManagedVoiceRef[]
  deletedVoiceRefs: ManagedVoiceRef[]
}

function readTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function toRefKey(ref: ManagedVoiceRef): string {
  return `${ref.provider}::${ref.voiceId}`
}

function normalizeManagedProvider(value: unknown): ManagedVoiceProvider | null {
  const raw = readTrimmedString(value)
  if (!raw) return null
  const providerKey = getProviderKey(raw).toLowerCase()
  if (providerKey === 'bailian' || providerKey === 'openai-compatible') {
    return providerKey
  }
  return null
}

function looksLikeBailianManagedVoiceId(voiceId: string): boolean {
  return voiceId.startsWith('qwen-tts-vd-')
}

export function resolveManagedVoiceRef(binding: ManagedVoiceBinding): ManagedVoiceRef | null {
  const voiceId = readTrimmedString(binding.voiceId)
  if (!voiceId) return null

  const explicitProvider = normalizeManagedProvider(binding.provider) ?? normalizeManagedProvider(binding.voiceProvider)
  if (explicitProvider) {
    return { provider: explicitProvider, voiceId }
  }

  const voiceType = readTrimmedString(binding.voiceType).toLowerCase()
  if (voiceType === 'rainboxs-designed') {
    return { provider: 'openai-compatible', voiceId }
  }
  if (voiceType === 'qwen-designed' || looksLikeBailianManagedVoiceId(voiceId)) {
    return { provider: 'bailian', voiceId }
  }
  return null
}

export function collectManagedVoiceRefs(bindings: ManagedVoiceBinding[]): ManagedVoiceRef[] {
  const deduped = new Map<string, ManagedVoiceRef>()
  for (const binding of bindings) {
    const ref = resolveManagedVoiceRef(binding)
    if (!ref) continue
    deduped.set(toRefKey(ref), ref)
  }
  return Array.from(deduped.values())
}

function parseSpeakerVoiceBindings(raw: string | null | undefined): ManagedVoiceRef[] {
  const source = readTrimmedString(raw)
  if (!source) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    return []
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return []
  }

  const bindings: ManagedVoiceBinding[] = []
  for (const value of Object.values(parsed)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const node = value as Record<string, unknown>
    bindings.push({
      provider: readTrimmedString(node.providerId) || readTrimmedString(node.provider) || null,
      voiceId: readTrimmedString(node.voiceId) || null,
      voiceType: readTrimmedString(node.voiceType) || null,
    })
  }
  return collectManagedVoiceRefs(bindings)
}

export async function collectProjectManagedVoiceRefs(projectId: string): Promise<ManagedVoiceRef[]> {
  const novelProject = await prisma.novelPromotionProject.findUnique({
    where: { projectId },
    select: {
      characters: {
        select: {
          voiceProvider: true,
          voiceId: true,
          voiceType: true,
        },
      },
      episodes: {
        select: {
          speakerVoices: true,
        },
      },
    },
  })
  if (!novelProject) return []

  const bindings: ManagedVoiceBinding[] = []
  for (const character of novelProject.characters) {
    bindings.push({
      provider: character.voiceProvider,
      voiceId: character.voiceId,
      voiceType: character.voiceType,
    })
  }

  const refs = collectManagedVoiceRefs(bindings)
  for (const episode of novelProject.episodes) {
    for (const ref of parseSpeakerVoiceBindings(episode.speakerVoices)) {
      refs.push(ref)
    }
  }

  return collectManagedVoiceRefs(refs)
}

async function findReferencedVoiceRefKeys(params: {
  voiceRefs: ManagedVoiceRef[]
  scope: CleanupReferenceScope
}): Promise<Set<string>> {
  const referenced = new Set<string>()
  const candidateRefs = params.voiceRefs
  const candidateKeys = new Set(candidateRefs.map((ref) => toRefKey(ref)))
  const candidateVoiceIds = Array.from(new Set(candidateRefs.map((ref) => ref.voiceId)))
  const scope = params.scope

  const addIfReferenced = (binding: ManagedVoiceBinding) => {
    const ref = resolveManagedVoiceRef(binding)
    if (!ref) return
    const key = toRefKey(ref)
    if (candidateKeys.has(key)) {
      referenced.add(key)
    }
  }

  const novelCharacters = await prisma.novelPromotionCharacter.findMany({
    where: {
      voiceId: { in: candidateVoiceIds },
      ...(scope.excludeNovelCharacterId ? { id: { not: scope.excludeNovelCharacterId } } : {}),
      novelPromotionProject: {
        project: {
          userId: scope.userId,
          ...(scope.excludeProjectId ? { id: { not: scope.excludeProjectId } } : {}),
        },
      },
    },
    select: {
      voiceProvider: true,
      voiceId: true,
      voiceType: true,
    },
  })
  for (const row of novelCharacters) {
    addIfReferenced({
      provider: row.voiceProvider,
      voiceId: row.voiceId,
      voiceType: row.voiceType,
    })
  }

  const globalCharacters = await prisma.globalCharacter.findMany({
    where: {
      userId: scope.userId,
      voiceId: { in: candidateVoiceIds },
      ...(scope.excludeGlobalCharacterId ? { id: { not: scope.excludeGlobalCharacterId } } : {}),
    },
    select: {
      voiceProvider: true,
      voiceId: true,
      voiceType: true,
    },
  })
  for (const row of globalCharacters) {
    addIfReferenced({
      provider: row.voiceProvider,
      voiceId: row.voiceId,
      voiceType: row.voiceType,
    })
  }

  const globalVoices = await prisma.globalVoice.findMany({
    where: {
      userId: scope.userId,
      voiceId: { in: candidateVoiceIds },
      ...(scope.excludeGlobalVoiceId ? { id: { not: scope.excludeGlobalVoiceId } } : {}),
    },
    select: {
      id: true,
      provider: true,
      voiceId: true,
      voiceType: true,
    },
  })
  for (const row of globalVoices) {
    addIfReferenced({
      provider: row.provider,
      voiceId: row.voiceId,
      voiceType: row.voiceType,
    })
  }

  const episodes = await prisma.novelPromotionEpisode.findMany({
    where: {
      speakerVoices: { not: null },
      novelPromotionProject: {
        project: {
          userId: scope.userId,
          ...(scope.excludeProjectId ? { id: { not: scope.excludeProjectId } } : {}),
        },
      },
    },
    select: { speakerVoices: true },
  })
  for (const episode of episodes) {
    for (const ref of parseSpeakerVoiceBindings(episode.speakerVoices)) {
      const key = toRefKey(ref)
      if (candidateKeys.has(key)) {
        referenced.add(key)
      }
    }
  }

  return referenced
}

export async function cleanupUnreferencedManagedVoices(params: {
  voiceRefs: ManagedVoiceRef[]
  scope: CleanupReferenceScope
}): Promise<ManagedVoiceCleanupResult> {
  const requestedVoiceRefs = collectManagedVoiceRefs(params.voiceRefs)
  if (requestedVoiceRefs.length === 0) {
    return {
      requestedVoiceRefs: [],
      skippedReferencedVoiceRefs: [],
      skippedUnsupportedVoiceRefs: [],
      deletedVoiceRefs: [],
    }
  }

  const referencedKeys = await findReferencedVoiceRefKeys({
    voiceRefs: requestedVoiceRefs,
    scope: params.scope,
  })

  const skippedReferencedVoiceRefs = requestedVoiceRefs.filter((ref) => referencedKeys.has(toRefKey(ref)))
  const toDelete = requestedVoiceRefs.filter((ref) => !referencedKeys.has(toRefKey(ref)))

  const skippedUnsupportedVoiceRefs: ManagedVoiceRef[] = []
  const deletedVoiceRefs: ManagedVoiceRef[] = []

  const bailianRefs = toDelete.filter((ref) => ref.provider === 'bailian')
  if (bailianRefs.length > 0) {
    const { apiKey } = await getProviderConfig(params.scope.userId, 'bailian')
    for (const ref of bailianRefs) {
      try {
        await deleteBailianVoice({ apiKey, voiceId: ref.voiceId })
        deletedVoiceRefs.push(ref)
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(`BAILIAN_VOICE_CLEANUP_FAILED(${ref.voiceId}): ${message}`)
      }
    }
  }

  for (const ref of toDelete) {
    if (ref.provider !== 'bailian') {
      skippedUnsupportedVoiceRefs.push(ref)
    }
  }

  return {
    requestedVoiceRefs,
    skippedReferencedVoiceRefs,
    skippedUnsupportedVoiceRefs,
    deletedVoiceRefs,
  }
}
