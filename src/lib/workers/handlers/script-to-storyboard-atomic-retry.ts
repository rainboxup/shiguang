import { buildCharactersIntroduction } from '@/lib/constants'
import { normalizeAnyError } from '@/lib/errors/normalize'
import type {
  ScriptToStoryboardPromptTemplates,
  ScriptToStoryboardStepMeta,
  ScriptToStoryboardStepOutput,
} from '@/lib/novel-promotion/script-to-storyboard/orchestrator'
import {
  estimateStoryboardStepMaxOutputTokens,
  getExpectedStoryboardPanelNumbers,
  JsonParseError,
  mergePanelsWithRules,
  parseActingDirections,
  parsePhotographyRules,
  parseStoryboardDetailPanels,
  parseStoryboardPlanPanels,
  validateActingDirections,
  validatePhotographyRules,
  validateStoryboardDetailPanels,
  validateStoryboardPlanPanels,
} from '@/lib/novel-promotion/script-to-storyboard/validation'
import { listArtifacts } from '@/lib/run-runtime/service'
import {
  type ActingDirection,
  type CharacterAsset,
  type ClipCharacterRef,
  formatClipId,
  getFilteredAppearanceList,
  getFilteredFullDescription,
  getFilteredLocationsDescription,
  type LocationAsset,
  type PhotographyRule,
  type StoryboardPanel,
} from '@/lib/storyboard-phases'
import type { ClipPanelsResult, JsonRecord } from './script-to-storyboard-helpers'

type StoryboardClipInput = {
  id: string
  content: string | null
  characters: string | null
  location: string | null
  screenplay: string | null
}

export type StoryboardRetryPhase = 'phase1' | 'phase2_cinematography' | 'phase2_acting' | 'phase3_detail'

export type StoryboardRetryTarget = {
  stepKey: string
  clipId: string
  phase: StoryboardRetryPhase
}

export type ScriptToStoryboardAtomicRetryResult = {
  clipPanels: ClipPanelsResult[]
  phase1PanelsByClipId: Record<string, StoryboardPanel[]>
  phase2CinematographyByClipId: Record<string, PhotographyRule[]>
  phase2ActingByClipId: Record<string, ActingDirection[]>
  phase3PanelsByClipId: Record<string, StoryboardPanel[]>
  totalPanelCount: number
  totalStepCount: number
}

type StepRunner = (
  meta: ScriptToStoryboardStepMeta,
  prompt: string,
  action: string,
  maxOutputTokens: number,
) => Promise<ScriptToStoryboardStepOutput>

const MAX_STEP_ATTEMPTS = 3
const MAX_RETRY_DELAY_MS = 10_000

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asObjectArray(value: unknown): JsonRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is JsonRecord => typeof item === 'object' && item !== null)
}

function parseClipCharacters(raw: string | null): ClipCharacterRef[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      throw new Error('characters field must be JSON array')
    }
    return parsed as ClipCharacterRef[]
  } catch (error) {
    throw new Error(`Invalid clip characters JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function parseScreenplay(raw: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid clip screenplay JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function shouldRetryStepError(error: unknown, message: string, retryable: boolean) {
  if (error instanceof JsonParseError) return true
  if (retryable) return true
  const lowerMessage = message.toLowerCase()
  return lowerMessage.includes('json')
    || lowerMessage.includes('parse')
    || lowerMessage.includes('panel coverage mismatch')
    || lowerMessage.includes('panel_number')
    || lowerMessage.includes('description is empty')
    || lowerMessage.includes('location is empty')
    || lowerMessage.includes('source_text is empty')
}

function computeRetryDelayMs(attempt: number) {
  const base = Math.min(1_000 * Math.pow(2, Math.max(0, attempt - 1)), MAX_RETRY_DELAY_MS)
  const jitter = Math.floor(Math.random() * 300)
  return base + jitter
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractArtifactRows<T extends JsonRecord>(payload: unknown, key: string): T[] {
  const record = asObject(payload)
  if (!record) return []
  return asObjectArray(record[key]) as T[]
}

async function readArtifactRows<T extends JsonRecord>(params: {
  runId: string
  clipId: string
  artifactType: string
  key: string
}) {
  const rows = await listArtifacts({
    runId: params.runId,
    artifactType: params.artifactType,
    refId: params.clipId,
    limit: 1,
  })
  const artifact = rows[0]
  if (!artifact) return []
  return extractArtifactRows<T>(artifact.payload, params.key)
}

function getStepNumbers(params: {
  phase: StoryboardRetryPhase
  clipIndex: number
  totalClipCount: number
}) {
  const zeroBasedClipIndex = params.clipIndex
  const totalStepCount = params.totalClipCount * 4 + 2
  if (params.phase === 'phase1') {
    return { stepIndex: zeroBasedClipIndex + 1, stepTotal: totalStepCount }
  }
  if (params.phase === 'phase2_cinematography') {
    return {
      stepIndex: params.totalClipCount + zeroBasedClipIndex * 3 + 1,
      stepTotal: totalStepCount,
    }
  }
  if (params.phase === 'phase2_acting') {
    return {
      stepIndex: params.totalClipCount + zeroBasedClipIndex * 3 + 2,
      stepTotal: totalStepCount,
    }
  }
  return {
    stepIndex: params.totalClipCount + zeroBasedClipIndex * 3 + 3,
    stepTotal: totalStepCount,
  }
}

function buildStepMeta(params: {
  target: StoryboardRetryTarget
  clipIndex: number
  totalClipCount: number
}): ScriptToStoryboardStepMeta {
  const stepNumbers = getStepNumbers({
    phase: params.target.phase,
    clipIndex: params.clipIndex,
    totalClipCount: params.totalClipCount,
  })
  const stepKey = params.target.stepKey
  const groupId = `clip_${params.target.clipId}`

  if (params.target.phase === 'phase1') {
    return {
      stepId: stepKey,
      stepTitle: 'progress.streamStep.storyboardPlan',
      stepIndex: stepNumbers.stepIndex,
      stepTotal: stepNumbers.stepTotal,
      groupId,
      parallelKey: 'phase1',
      retryable: true,
    }
  }
  if (params.target.phase === 'phase2_cinematography') {
    return {
      stepId: stepKey,
      stepTitle: 'progress.streamStep.cinematographyRules',
      stepIndex: stepNumbers.stepIndex,
      stepTotal: stepNumbers.stepTotal,
      dependsOn: [`clip_${params.target.clipId}_phase1`],
      groupId,
      parallelKey: 'phase2',
      retryable: true,
    }
  }
  if (params.target.phase === 'phase2_acting') {
    return {
      stepId: stepKey,
      stepTitle: 'progress.streamStep.actingDirection',
      stepIndex: stepNumbers.stepIndex,
      stepTotal: stepNumbers.stepTotal,
      dependsOn: [`clip_${params.target.clipId}_phase1`],
      groupId,
      parallelKey: 'phase2',
      retryable: true,
    }
  }
  return {
    stepId: stepKey,
    stepTitle: 'progress.streamStep.storyboardDetailRefine',
    stepIndex: stepNumbers.stepIndex,
    stepTotal: stepNumbers.stepTotal,
    dependsOn: [
      `clip_${params.target.clipId}_phase2_cinematography`,
      `clip_${params.target.clipId}_phase2_acting`,
    ],
    groupId,
    parallelKey: 'phase3',
    retryable: true,
  }
}

async function runStepWithRetry<T>(params: {
  runStep: StepRunner
  baseMeta: ScriptToStoryboardStepMeta
  prompt: string
  action: string
  maxOutputTokens: number
  parse: (text: string) => T
  retryStepAttempt: number
}) {
  let lastError: Error | null = null
  for (let attempt = 1; attempt <= MAX_STEP_ATTEMPTS; attempt += 1) {
    const stepAttempt = params.retryStepAttempt + attempt - 1
    const meta: ScriptToStoryboardStepMeta = {
      ...params.baseMeta,
      stepAttempt,
    }
    try {
      const output = await params.runStep(meta, params.prompt, params.action, params.maxOutputTokens)
      const parsed = params.parse(output.text)
      return parsed
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
      const normalized = normalizeAnyError(error, { context: 'worker' })
      const shouldRetry = attempt < MAX_STEP_ATTEMPTS
        && shouldRetryStepError(error, normalized.message, normalized.retryable)
      if (!shouldRetry) break
      const retryDelayMs = computeRetryDelayMs(attempt)
      await wait(retryDelayMs)
    }
  }
  throw lastError || new Error('step execution failed')
}

function requireRows<T extends JsonRecord>(rows: T[], label: string) {
  if (rows.length === 0) {
    throw new Error(`missing dependency artifact: ${label}`)
  }
  return rows
}

export function parseStoryboardRetryTarget(stepKey: string): StoryboardRetryTarget | null {
  const trimmed = stepKey.trim()
  if (!trimmed) return null
  const match = /^clip_(.+)_(phase1|phase2_cinematography|phase2_acting|phase3_detail)$/.exec(trimmed)
  if (!match) return null
  const clipId = (match[1] || '').trim()
  const phase = match[2] as StoryboardRetryPhase
  if (!clipId) return null
  return {
    stepKey: trimmed,
    clipId,
    phase,
  }
}

export async function runScriptToStoryboardAtomicRetry(params: {
  runId: string
  retryTarget: StoryboardRetryTarget
  retryStepAttempt: number
  clip: StoryboardClipInput
  clipIndex: number
  totalClipCount: number
  novelPromotionData: {
    characters: CharacterAsset[]
    locations: LocationAsset[]
  }
  promptTemplates: ScriptToStoryboardPromptTemplates
  runStep: StepRunner
}): Promise<ScriptToStoryboardAtomicRetryResult> {
  const clipCharacters = parseClipCharacters(params.clip.characters)
  const clipLocation = params.clip.location || null
  const filteredFullDescription = getFilteredFullDescription(params.novelPromotionData.characters || [], clipCharacters)
  const filteredLocationsDescription = getFilteredLocationsDescription(
    params.novelPromotionData.locations || [],
    clipLocation,
  )
  const buildMetaForPhase = (phase: StoryboardRetryPhase) => buildStepMeta({
    target: {
      stepKey: `clip_${params.retryTarget.clipId}_${phase}`,
      clipId: params.retryTarget.clipId,
      phase,
    },
    clipIndex: params.clipIndex,
    totalClipCount: params.totalClipCount,
  })

  const phase1PanelsByClipId: Record<string, StoryboardPanel[]> = {}
  const phase2CinematographyByClipId: Record<string, PhotographyRule[]> = {}
  const phase2ActingByClipId: Record<string, ActingDirection[]> = {}
  const phase3PanelsByClipId: Record<string, StoryboardPanel[]> = {}
  const clipPanels: ClipPanelsResult[] = []

  let phase1Panels = await readArtifactRows<StoryboardPanel>({
    runId: params.runId,
    clipId: params.retryTarget.clipId,
    artifactType: 'storyboard.clip.phase1',
    key: 'panels',
  })
  let phase2Cinematography = await readArtifactRows<PhotographyRule>({
    runId: params.runId,
    clipId: params.retryTarget.clipId,
    artifactType: 'storyboard.clip.phase2.cine',
    key: 'rules',
  })
  let phase2Acting = await readArtifactRows<ActingDirection>({
    runId: params.runId,
    clipId: params.retryTarget.clipId,
    artifactType: 'storyboard.clip.phase2.acting',
    key: 'directions',
  })
  let phase3Panels = await readArtifactRows<StoryboardPanel>({
    runId: params.runId,
    clipId: params.retryTarget.clipId,
    artifactType: 'storyboard.clip.phase3',
    key: 'panels',
  })

  const clipContent = typeof params.clip.content === 'string' ? params.clip.content.trim() : ''
  const filteredAppearanceList = getFilteredAppearanceList(params.novelPromotionData.characters || [], clipCharacters)
  const charactersLibName = (params.novelPromotionData.characters || []).map((item) => item.name).join(', ') || '无'
  const locationsLibName = (params.novelPromotionData.locations || []).map((item) => item.name).join(', ') || '无'
  const charactersIntroduction = buildCharactersIntroduction(params.novelPromotionData.characters || [])
  const screenplay = parseScreenplay(params.clip.screenplay)
  const clipJson = JSON.stringify(
    {
      id: params.clip.id,
      content: clipContent,
      characters: clipCharacters,
      location: clipLocation,
    },
    null,
    2,
  )

  const buildPhase1Panels = async (forceRebuild = false) => {
    if (!forceRebuild && phase1Panels.length > 0) {
      try {
        phase1Panels = validateStoryboardPlanPanels(
          phase1Panels,
          `artifact:phase1:${formatClipId(params.clip)}`,
        )
        phase1PanelsByClipId[params.clip.id] = phase1Panels
        return phase1Panels
      } catch (error) {
        if (!(error instanceof JsonParseError)) throw error
        phase1Panels = []
      }
    }
    if (!clipContent) {
      throw new Error(`Clip ${formatClipId(params.clip)} content is empty`)
    }

    let phase1Prompt = params.promptTemplates.phase1PlanTemplate
      .replace('{characters_lib_name}', charactersLibName)
      .replace('{locations_lib_name}', locationsLibName)
      .replace('{characters_introduction}', charactersIntroduction)
      .replace('{characters_appearance_list}', filteredAppearanceList)
      .replace('{characters_full_description}', filteredFullDescription)
      .replace('{clip_json}', clipJson)

    if (screenplay) {
      phase1Prompt = phase1Prompt.replace('{clip_content}', `【剧本格式】\n${JSON.stringify(screenplay, null, 2)}`)
    } else {
      phase1Prompt = phase1Prompt.replace('{clip_content}', clipContent)
    }

    phase1Panels = await runStepWithRetry({
      runStep: params.runStep,
      baseMeta: buildMetaForPhase('phase1'),
      prompt: phase1Prompt,
      action: 'storyboard_phase1_plan',
      maxOutputTokens: estimateStoryboardStepMaxOutputTokens('phase1'),
      parse: (text) => parseStoryboardPlanPanels(text, `phase1:${formatClipId(params.clip)}`),
      retryStepAttempt: params.retryTarget.phase === 'phase1' ? params.retryStepAttempt : 1,
    })
    phase1PanelsByClipId[params.clip.id] = phase1Panels
    return phase1Panels
  }

  const getExpectedPanelNumbers = async () => {
    const planPanels = await buildPhase1Panels(false)
    return getExpectedStoryboardPanelNumbers(
      requireRows(planPanels, 'storyboard.clip.phase1'),
      `phase1:${formatClipId(params.clip)}`,
    )
  }

  const buildPhase2Cinematography = async (forceRebuild = false) => {
    const planPanels = await buildPhase1Panels(false)
    const expectedPanelNumbers = await getExpectedPanelNumbers()

    if (!forceRebuild && phase2Cinematography.length > 0) {
      try {
        phase2Cinematography = validatePhotographyRules(
          phase2Cinematography,
          expectedPanelNumbers,
          `artifact:phase2:${formatClipId(params.clip)}`,
        )
        phase2CinematographyByClipId[params.clip.id] = phase2Cinematography
        return phase2Cinematography
      } catch (error) {
        if (!(error instanceof JsonParseError)) throw error
        phase2Cinematography = []
      }
    }

    const phase2Prompt = params.promptTemplates.phase2CinematographyTemplate
      .replace('{panels_json}', JSON.stringify(planPanels, null, 2))
      .replace(/\{panel_count\}/g, String(planPanels.length))
      .replace('{locations_description}', filteredLocationsDescription)
      .replace('{characters_info}', filteredFullDescription)

    phase2Cinematography = await runStepWithRetry({
      runStep: params.runStep,
      baseMeta: buildMetaForPhase('phase2_cinematography'),
      prompt: phase2Prompt,
      action: 'storyboard_phase2_cinematography',
      maxOutputTokens: estimateStoryboardStepMaxOutputTokens('phase2_cinematography', planPanels.length),
      parse: (text) => parsePhotographyRules(
        text,
        expectedPanelNumbers,
        `phase2:${formatClipId(params.clip)}`,
      ),
      retryStepAttempt: params.retryTarget.phase === 'phase2_cinematography' ? params.retryStepAttempt : 1,
    })
    phase2CinematographyByClipId[params.clip.id] = phase2Cinematography
    return phase2Cinematography
  }

  const buildPhase2Acting = async (forceRebuild = false) => {
    const planPanels = await buildPhase1Panels(false)
    const expectedPanelNumbers = await getExpectedPanelNumbers()

    if (!forceRebuild && phase2Acting.length > 0) {
      try {
        phase2Acting = validateActingDirections(
          phase2Acting,
          expectedPanelNumbers,
          `artifact:phase2-acting:${formatClipId(params.clip)}`,
        )
        phase2ActingByClipId[params.clip.id] = phase2Acting
        return phase2Acting
      } catch (error) {
        if (!(error instanceof JsonParseError)) throw error
        phase2Acting = []
      }
    }

    const phase2ActingPrompt = params.promptTemplates.phase2ActingTemplate
      .replace('{panels_json}', JSON.stringify(planPanels, null, 2))
      .replace(/\{panel_count\}/g, String(planPanels.length))
      .replace('{characters_info}', filteredFullDescription)

    phase2Acting = await runStepWithRetry({
      runStep: params.runStep,
      baseMeta: buildMetaForPhase('phase2_acting'),
      prompt: phase2ActingPrompt,
      action: 'storyboard_phase2_acting',
      maxOutputTokens: estimateStoryboardStepMaxOutputTokens('phase2_acting', planPanels.length),
      parse: (text) => parseActingDirections(
        text,
        expectedPanelNumbers,
        `phase2-acting:${formatClipId(params.clip)}`,
      ),
      retryStepAttempt: params.retryTarget.phase === 'phase2_acting' ? params.retryStepAttempt : 1,
    })
    phase2ActingByClipId[params.clip.id] = phase2Acting
    return phase2Acting
  }

  const buildPhase3Panels = async (forceRebuild = false) => {
    const planPanels = await buildPhase1Panels(false)
    const expectedPanelNumbers = await getExpectedPanelNumbers()

    if (!forceRebuild && phase3Panels.length > 0) {
      try {
        phase3Panels = validateStoryboardDetailPanels(
          phase3Panels,
          expectedPanelNumbers,
          `artifact:phase3:${formatClipId(params.clip)}`,
        )
        phase3PanelsByClipId[params.clip.id] = phase3Panels
        return phase3Panels
      } catch (error) {
        if (!(error instanceof JsonParseError)) throw error
        phase3Panels = []
      }
    }

    const phase3Prompt = params.promptTemplates.phase3DetailTemplate
      .replace('{panels_json}', JSON.stringify(planPanels, null, 2))
      .replace('{characters_age_gender}', filteredFullDescription)
      .replace('{locations_description}', filteredLocationsDescription)

    phase3Panels = await runStepWithRetry({
      runStep: params.runStep,
      baseMeta: buildMetaForPhase('phase3_detail'),
      prompt: phase3Prompt,
      action: 'storyboard_phase3_detail',
      maxOutputTokens: estimateStoryboardStepMaxOutputTokens('phase3_detail', planPanels.length),
      parse: (text) => parseStoryboardDetailPanels(
        text,
        expectedPanelNumbers,
        `phase3:${formatClipId(params.clip)}`,
      ),
      retryStepAttempt: params.retryTarget.phase === 'phase3_detail' ? params.retryStepAttempt : 1,
    })
    phase3PanelsByClipId[params.clip.id] = phase3Panels
    return phase3Panels
  }

  if (params.retryTarget.phase === 'phase1') {
    await buildPhase1Panels(true)
  } else if (params.retryTarget.phase === 'phase2_cinematography') {
    await buildPhase1Panels(false)
    await buildPhase2Cinematography(true)
    await buildPhase2Acting(false)
    await buildPhase3Panels(false)
  } else if (params.retryTarget.phase === 'phase2_acting') {
    await buildPhase1Panels(false)
    await buildPhase2Cinematography(false)
    await buildPhase2Acting(true)
    await buildPhase3Panels(false)
  } else {
    await buildPhase1Panels(false)
    await buildPhase2Cinematography(false)
    await buildPhase2Acting(false)
    await buildPhase3Panels(true)
  }

  if (params.retryTarget.phase !== 'phase1') {
    const expectedPanelNumbers = await getExpectedPanelNumbers()
    const finalPanels = mergePanelsWithRules({
      finalPanels: validateStoryboardDetailPanels(
        requireRows(phase3Panels, 'storyboard.clip.phase3'),
        expectedPanelNumbers,
        `final:phase3:${formatClipId(params.clip)}`,
      ),
      photographyRules: validatePhotographyRules(
        requireRows(phase2Cinematography, 'storyboard.clip.phase2.cine'),
        expectedPanelNumbers,
        `final:phase2:${formatClipId(params.clip)}`,
      ),
      actingDirections: validateActingDirections(
        requireRows(phase2Acting, 'storyboard.clip.phase2.acting'),
        expectedPanelNumbers,
        `final:phase2-acting:${formatClipId(params.clip)}`,
      ),
    })
    clipPanels.push({
      clipId: params.clip.id,
      clipIndex: params.clipIndex + 1,
      finalPanels,
    })
  }

  const totalPanelCount = clipPanels.reduce((sum, item) => sum + item.finalPanels.length, 0)
  return {
    clipPanels,
    phase1PanelsByClipId,
    phase2CinematographyByClipId,
    phase2ActingByClipId,
    phase3PanelsByClipId,
    totalPanelCount,
    totalStepCount: params.totalClipCount * 4 + 2,
  }
}
