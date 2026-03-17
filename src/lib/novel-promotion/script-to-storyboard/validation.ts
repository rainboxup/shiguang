import { safeParseJsonArray } from '@/lib/json-repair'
import type {
  ActingDirection,
  PhotographyRule,
  StoryboardPanel,
} from '@/lib/storyboard-phases'

type JsonRecord = Record<string, unknown>
type PanelNumberedRow = JsonRecord & { panel_number?: unknown }

export type StoryboardStepKind =
  | 'phase1'
  | 'phase2_cinematography'
  | 'phase2_acting'
  | 'phase3_detail'

const MAX_OUTPUT_TOKENS_CAP = 12_288

export class JsonParseError extends Error {
  rawText: string

  constructor(message: string, rawText: string) {
    super(message)
    this.name = 'JsonParseError'
    this.rawText = rawText
  }
}

function toRawText(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function hasMeaningfulText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim() !== '无'
}

function formatPanelNumbers(panelNumbers: number[]) {
  return panelNumbers.length > 0 ? panelNumbers.join(', ') : '∅'
}

function toPanelNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value)
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10)
    return parsed > 0 ? parsed : null
  }
  return null
}

function getPanelNumbers(rows: PanelNumberedRow[], label: string, rawText: string): number[] {
  return rows.map((row, index) => {
    const panelNumber = toPanelNumber(row.panel_number)
    if (panelNumber === null) {
      throw new JsonParseError(
        `${label}: invalid panel_number at index=${index}`,
        rawText,
      )
    }
    return panelNumber
  })
}

function assertUniquePanelNumbers(panelNumbers: number[], label: string, rawText: string) {
  const seen = new Set<number>()
  for (const panelNumber of panelNumbers) {
    if (seen.has(panelNumber)) {
      throw new JsonParseError(`${label}: duplicate panel_number=${panelNumber}`, rawText)
    }
    seen.add(panelNumber)
  }
}

function assertSequentialPanelNumbers(panelNumbers: number[], label: string, rawText: string) {
  const sorted = [...panelNumbers].sort((a, b) => a - b)
  for (let index = 0; index < sorted.length; index += 1) {
    const expected = index + 1
    if (sorted[index] !== expected) {
      throw new JsonParseError(
        `${label}: panel_number sequence must start at 1 and be consecutive, got [${formatPanelNumbers(sorted)}]`,
        rawText,
      )
    }
  }
}

function assertExactPanelCoverage(
  panelNumbers: number[],
  expectedPanelNumbers: number[],
  label: string,
  rawText: string,
) {
  assertUniquePanelNumbers(panelNumbers, label, rawText)

  const actualSorted = [...panelNumbers].sort((a, b) => a - b)
  const expectedSorted = [...expectedPanelNumbers].sort((a, b) => a - b)
  const expectedSet = new Set(expectedSorted)
  const actualSet = new Set(actualSorted)
  const missing = expectedSorted.filter((panelNumber) => !actualSet.has(panelNumber))
  const extra = actualSorted.filter((panelNumber) => !expectedSet.has(panelNumber))

  if (
    actualSorted.length !== expectedSorted.length
    || missing.length > 0
    || extra.length > 0
  ) {
    throw new JsonParseError(
      `${label}: panel coverage mismatch (expected [${formatPanelNumbers(expectedSorted)}], got [${formatPanelNumbers(actualSorted)}], missing [${formatPanelNumbers(missing)}], extra [${formatPanelNumbers(extra)}])`,
      rawText,
    )
  }
}

function assertStoryboardPanelFields(
  panels: StoryboardPanel[],
  label: string,
  rawText: string,
) {
  panels.forEach((panel, index) => {
    if (!hasMeaningfulText(panel.description)) {
      throw new JsonParseError(
        `${label}: description is empty for panel_number=${String(panel.panel_number)} at index=${index}`,
        rawText,
      )
    }
    if (!hasMeaningfulText(panel.location)) {
      throw new JsonParseError(
        `${label}: location is empty for panel_number=${String(panel.panel_number)} at index=${index}`,
        rawText,
      )
    }
    if (!hasMeaningfulText(panel.source_text)) {
      throw new JsonParseError(
        `${label}: source_text is empty for panel_number=${String(panel.panel_number)} at index=${index}`,
        rawText,
      )
    }
  })
}

function assertActingDirectionFields(
  directions: ActingDirection[],
  label: string,
  rawText: string,
) {
  directions.forEach((direction, index) => {
    if (!Array.isArray(direction.characters)) {
      throw new JsonParseError(
        `${label}: characters is missing for panel_number=${String(direction.panel_number)} at index=${index}`,
        rawText,
      )
    }
  })
}

function assertCinematographyFields(
  rules: PhotographyRule[],
  label: string,
  rawText: string,
) {
  rules.forEach((rule, index) => {
    const hasLighting =
      (typeof rule.lighting === 'string' && rule.lighting.trim().length > 0)
      || (!!rule.lighting && typeof rule.lighting === 'object')
    if (!hasLighting) {
      throw new JsonParseError(
        `${label}: lighting is empty for panel_number=${String(rule.panel_number)} at index=${index}`,
        rawText,
      )
    }
  })
}

function parseJsonArray<T extends JsonRecord>(responseText: string, label: string): T[] {
  try {
    const rows = safeParseJsonArray(responseText)
    if (rows.length === 0) {
      throw new JsonParseError(`${label}: empty result`, responseText)
    }
    return rows as T[]
  } catch (error) {
    if (error instanceof JsonParseError) throw error
    throw new JsonParseError(
      `${label}: ${error instanceof Error ? error.message : String(error)}`,
      responseText,
    )
  }
}

export function getExpectedStoryboardPanelNumbers(
  panels: StoryboardPanel[],
  label: string,
  rawText?: string,
): number[] {
  const serialized = rawText || toRawText(panels)
  const panelNumbers = getPanelNumbers(panels as PanelNumberedRow[], label, serialized)
  assertUniquePanelNumbers(panelNumbers, label, serialized)
  assertSequentialPanelNumbers(panelNumbers, label, serialized)
  return panelNumbers
}

export function validateStoryboardPlanPanels(
  panels: StoryboardPanel[],
  label: string,
  rawText?: string,
): StoryboardPanel[] {
  const serialized = rawText || toRawText(panels)
  getExpectedStoryboardPanelNumbers(panels, label, serialized)
  assertStoryboardPanelFields(panels, label, serialized)
  return panels
}

export function validatePhotographyRules(
  rules: PhotographyRule[],
  expectedPanelNumbers: number[],
  label: string,
  rawText?: string,
): PhotographyRule[] {
  const serialized = rawText || toRawText(rules)
  const panelNumbers = getPanelNumbers(rules as PanelNumberedRow[], label, serialized)
  assertExactPanelCoverage(panelNumbers, expectedPanelNumbers, label, serialized)
  assertCinematographyFields(rules, label, serialized)
  return rules
}

export function validateActingDirections(
  directions: ActingDirection[],
  expectedPanelNumbers: number[],
  label: string,
  rawText?: string,
): ActingDirection[] {
  const serialized = rawText || toRawText(directions)
  const panelNumbers = getPanelNumbers(directions as PanelNumberedRow[], label, serialized)
  assertExactPanelCoverage(panelNumbers, expectedPanelNumbers, label, serialized)
  assertActingDirectionFields(directions, label, serialized)
  return directions
}

export function validateStoryboardDetailPanels(
  panels: StoryboardPanel[],
  expectedPanelNumbers: number[],
  label: string,
  rawText?: string,
): StoryboardPanel[] {
  const serialized = rawText || toRawText(panels)
  const panelNumbers = getPanelNumbers(panels as PanelNumberedRow[], label, serialized)
  assertExactPanelCoverage(panelNumbers, expectedPanelNumbers, label, serialized)
  assertStoryboardPanelFields(panels, label, serialized)
  return panels
}

export function parseStoryboardPlanPanels(responseText: string, label: string): StoryboardPanel[] {
  const panels = parseJsonArray<StoryboardPanel>(responseText, label)
  return validateStoryboardPlanPanels(panels, label, responseText)
}

export function parsePhotographyRules(
  responseText: string,
  expectedPanelNumbers: number[],
  label: string,
): PhotographyRule[] {
  const rules = parseJsonArray<PhotographyRule>(responseText, label)
  return validatePhotographyRules(rules, expectedPanelNumbers, label, responseText)
}

export function parseActingDirections(
  responseText: string,
  expectedPanelNumbers: number[],
  label: string,
): ActingDirection[] {
  const directions = parseJsonArray<ActingDirection>(responseText, label)
  return validateActingDirections(directions, expectedPanelNumbers, label, responseText)
}

export function parseStoryboardDetailPanels(
  responseText: string,
  expectedPanelNumbers: number[],
  label: string,
): StoryboardPanel[] {
  const panels = parseJsonArray<StoryboardPanel>(responseText, label)
  return validateStoryboardDetailPanels(panels, expectedPanelNumbers, label, responseText)
}

export function estimateStoryboardStepMaxOutputTokens(
  kind: StoryboardStepKind,
  panelCount?: number,
): number {
  const normalizedPanelCount = Math.max(1, Math.floor(panelCount || 1))

  if (kind === 'phase1') {
    return 4_096
  }
  if (kind === 'phase2_cinematography') {
    return Math.min(MAX_OUTPUT_TOKENS_CAP, 1_400 + normalizedPanelCount * 420)
  }
  if (kind === 'phase2_acting') {
    return Math.min(MAX_OUTPUT_TOKENS_CAP, 1_200 + normalizedPanelCount * 280)
  }
  return Math.min(MAX_OUTPUT_TOKENS_CAP, 1_800 + normalizedPanelCount * 520)
}

export function mergePanelsWithRules(params: {
  finalPanels: StoryboardPanel[]
  photographyRules: PhotographyRule[]
  actingDirections: ActingDirection[]
}) {
  const { finalPanels, photographyRules, actingDirections } = params
  return finalPanels.map((panel, index) => {
    const rule = photographyRules.find((item) => item.panel_number === panel.panel_number)
    if (!rule) {
      throw new JsonParseError(
        `merge: missing photography rule for panel_number=${String(panel.panel_number)} at index=${index}`,
        toRawText({ finalPanels, photographyRules }),
      )
    }
    const acting = actingDirections.find((item) => item.panel_number === panel.panel_number)
    if (!acting) {
      throw new JsonParseError(
        `merge: missing acting direction for panel_number=${String(panel.panel_number)} at index=${index}`,
        toRawText({ finalPanels, actingDirections }),
      )
    }

    return {
      ...panel,
      photographyPlan: {
        composition: rule.composition,
        lighting: rule.lighting,
        colorPalette: rule.color_palette,
        atmosphere: rule.atmosphere,
        technicalNotes: rule.technical_notes,
      },
      actingNotes: acting.characters,
    }
  })
}
