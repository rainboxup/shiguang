import type { Job } from 'bullmq'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TASK_TYPE, type TaskJobData } from '@/lib/task/types'

type WorkerProcessor = (job: Job<TaskJobData>) => Promise<unknown>

const workerState = vi.hoisted(() => ({
  processor: null as WorkerProcessor | null,
}))

const reportTaskProgressMock = vi.hoisted(() => vi.fn(async () => undefined))
const reportTaskStreamChunkMock = vi.hoisted(() => vi.fn(async () => undefined))
const withTaskLifecycleMock = vi.hoisted(() =>
  vi.fn(async (job: Job<TaskJobData>, handler: WorkerProcessor) => await handler(job)),
)

const executeAiTextStepMock = vi.hoisted(() => vi.fn())
const withInternalLLMStreamCallbacksMock = vi.hoisted(() =>
  vi.fn(async (_callbacks: unknown, fn: () => Promise<unknown>) => await fn()),
)
const getProjectModelConfigMock = vi.hoisted(() => vi.fn())
const resolveInsertPanelUserInputMock = vi.hoisted(() => vi.fn())
const assertTaskActiveMock = vi.hoisted(() => vi.fn(async () => undefined))

const executePhase1Mock = vi.hoisted(() => vi.fn())
const executePhase2Mock = vi.hoisted(() => vi.fn())
const executePhase2ActingMock = vi.hoisted(() => vi.fn())
const executePhase3Mock = vi.hoisted(() => vi.fn())

const prismaMock = vi.hoisted(() => ({
  project: {
    findUnique: vi.fn(),
  },
  novelPromotionProject: {
    findUnique: vi.fn(),
  },
  novelPromotionStoryboard: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
  },
  $transaction: vi.fn(),
}))

const noopHandlerMocks = vi.hoisted(() => ({
  handleStoryToScriptTask: vi.fn(async () => ({ ok: true })),
  handleScriptToStoryboardTask: vi.fn(async () => ({ ok: true })),
  handleVoiceAnalyzeTask: vi.fn(async () => ({ ok: true })),
  handleAssetHubAIDesignTask: vi.fn(async () => ({ ok: true })),
  handleClipsBuildTask: vi.fn(async () => ({ ok: true })),
  handleAnalyzeNovelTask: vi.fn(async () => ({ ok: true })),
  handleScreenplayConvertTask: vi.fn(async () => ({ ok: true })),
  handleEpisodeSplitTask: vi.fn(async () => ({ ok: true })),
  handleAnalyzeGlobalTask: vi.fn(async () => ({ ok: true })),
  handleAssetHubAIModifyTask: vi.fn(async () => ({ ok: true })),
  handleReferenceToCharacterTask: vi.fn(async () => ({ ok: true })),
  handleShotAITask: vi.fn(async () => ({ ok: true })),
  handleCharacterProfileTask: vi.fn(async () => ({ ok: true })),
}))

vi.mock('bullmq', () => ({
  Queue: class {
    constructor(name: string) {
      void name
    }
  },
  Worker: class {
    constructor(name: string, processor: WorkerProcessor) {
      void name
      workerState.processor = processor
    }
  },
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/redis', () => ({ queueRedis: {} }))
vi.mock('@/lib/ai-runtime', () => ({
  executeAiTextStep: executeAiTextStepMock,
}))
vi.mock('@/lib/llm-observe/internal-stream-context', () => ({
  withInternalLLMStreamCallbacks: withInternalLLMStreamCallbacksMock,
}))
vi.mock('@/lib/storyboard-phases', () => ({
  executePhase1: executePhase1Mock,
  executePhase2: executePhase2Mock,
  executePhase2Acting: executePhase2ActingMock,
  executePhase3: executePhase3Mock,
}))
vi.mock('@/lib/config-service', () => ({
  getProjectModelConfig: getProjectModelConfigMock,
}))
vi.mock('@/lib/novel-promotion/insert-panel', () => ({
  resolveInsertPanelUserInput: resolveInsertPanelUserInputMock,
}))
vi.mock('@/lib/prompt-i18n', () => ({
  PROMPT_IDS: {
    NP_AGENT_STORYBOARD_INSERT: 'np_agent_storyboard_insert',
  },
  buildPrompt: vi.fn(() => 'insert-panel-prompt'),
}))
vi.mock('@/lib/workers/shared', () => ({
  reportTaskProgress: reportTaskProgressMock,
  reportTaskStreamChunk: reportTaskStreamChunkMock,
  withTaskLifecycle: withTaskLifecycleMock,
}))
vi.mock('@/lib/workers/utils', () => ({
  assertTaskActive: assertTaskActiveMock,
}))
vi.mock('@/lib/workers/handlers/story-to-script', () => ({
  handleStoryToScriptTask: noopHandlerMocks.handleStoryToScriptTask,
}))
vi.mock('@/lib/workers/handlers/script-to-storyboard', () => ({
  handleScriptToStoryboardTask: noopHandlerMocks.handleScriptToStoryboardTask,
}))
vi.mock('@/lib/workers/handlers/voice-analyze', () => ({
  handleVoiceAnalyzeTask: noopHandlerMocks.handleVoiceAnalyzeTask,
}))
vi.mock('@/lib/workers/handlers/asset-hub-ai-design', () => ({
  handleAssetHubAIDesignTask: noopHandlerMocks.handleAssetHubAIDesignTask,
}))
vi.mock('@/lib/workers/handlers/clips-build', () => ({
  handleClipsBuildTask: noopHandlerMocks.handleClipsBuildTask,
}))
vi.mock('@/lib/workers/handlers/analyze-novel', () => ({
  handleAnalyzeNovelTask: noopHandlerMocks.handleAnalyzeNovelTask,
}))
vi.mock('@/lib/workers/handlers/screenplay-convert', () => ({
  handleScreenplayConvertTask: noopHandlerMocks.handleScreenplayConvertTask,
}))
vi.mock('@/lib/workers/handlers/episode-split', () => ({
  handleEpisodeSplitTask: noopHandlerMocks.handleEpisodeSplitTask,
}))
vi.mock('@/lib/workers/handlers/analyze-global', () => ({
  handleAnalyzeGlobalTask: noopHandlerMocks.handleAnalyzeGlobalTask,
}))
vi.mock('@/lib/workers/handlers/asset-hub-ai-modify', () => ({
  handleAssetHubAIModifyTask: noopHandlerMocks.handleAssetHubAIModifyTask,
}))
vi.mock('@/lib/workers/handlers/reference-to-character', () => ({
  handleReferenceToCharacterTask: noopHandlerMocks.handleReferenceToCharacterTask,
}))
vi.mock('@/lib/workers/handlers/shot-ai-tasks', () => ({
  handleShotAITask: noopHandlerMocks.handleShotAITask,
}))
vi.mock('@/lib/workers/handlers/character-profile', () => ({
  handleCharacterProfileTask: noopHandlerMocks.handleCharacterProfileTask,
}))

function buildStoryboard(overrides?: Partial<{
  id: string
  clip: {
    id: string
    content: string | null
    characters: string | null
    location: string | null
    screenplay: string | null
  } | null
  episode: { id: string } | null
  panels: Array<{
    id: string
    panelIndex: number
    shotType: string | null
    cameraMove: string | null
    description: string | null
    videoPrompt: string | null
    location: string | null
    characters: string | null
    srtSegment: string | null
  }>
}>) {
  return {
    id: 'storyboard-1',
    clip: {
      id: 'clip-1',
      content: 'clip content',
      characters: null,
      location: null,
      screenplay: null,
    },
    episode: { id: 'episode-1' },
    panels: [
      {
        id: 'panel-1',
        panelIndex: 0,
        shotType: 'medium',
        cameraMove: 'pan',
        description: 'prev panel',
        videoPrompt: 'prev prompt',
        location: 'Old Town',
        characters: JSON.stringify([{ name: 'Hero' }]),
        srtSegment: '上一镜头',
      },
    ],
    ...(overrides || {}),
  }
}

function buildJob(params: {
  type: TaskJobData['type']
  targetType?: string
  targetId?: string
  payload?: Record<string, unknown>
}): Job<TaskJobData> {
  return {
    data: {
      taskId: 'task-text-1',
      type: params.type,
      locale: 'zh',
      projectId: 'project-1',
      episodeId: 'episode-1',
      targetType: params.targetType ?? 'NovelPromotionStoryboard',
      targetId: params.targetId ?? 'storyboard-1',
      payload: params.payload ?? {},
      userId: 'user-1',
    },
  } as unknown as Job<TaskJobData>
}

describe('worker text-worker project scope behavior', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    workerState.processor = null

    prismaMock.project.findUnique.mockResolvedValue({
      id: 'project-1',
      name: 'Project One',
    })
    prismaMock.novelPromotionProject.findUnique.mockResolvedValue({
      id: 'np-project-1',
      analysisModel: 'llm::analysis-1',
      characters: [],
      locations: [],
    })
    prismaMock.novelPromotionStoryboard.findUnique.mockResolvedValue(buildStoryboard())
    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValue(buildStoryboard())
    prismaMock.$transaction.mockImplementation(async (fn: (tx: {
      novelPromotionPanel: {
        deleteMany: (args: unknown) => Promise<unknown>
        update: (args: unknown) => Promise<unknown>
        create: (args: unknown) => Promise<unknown>
        findMany: (args: unknown) => Promise<Array<{ id: string; panelIndex: number }>>
      }
      novelPromotionStoryboard: {
        update: (args: unknown) => Promise<unknown>
      }
    }) => Promise<unknown>) => {
      const tx = {
        novelPromotionPanel: {
          deleteMany: async () => undefined,
          update: async () => undefined,
          create: async () => undefined,
          findMany: async () => [],
        },
        novelPromotionStoryboard: {
          update: async () => undefined,
        },
      }
      return await fn(tx)
    })

    executePhase1Mock.mockResolvedValue({ planPanels: [{ panel_number: 1 }] })
    executePhase2Mock.mockResolvedValue({ photographyRules: [] })
    executePhase2ActingMock.mockResolvedValue({ actingDirections: [] })
    executePhase3Mock.mockResolvedValue({
      finalPanels: [
        {
          panel_number: 1,
          shot_type: 'close-up',
          camera_move: 'static',
          description: 'new description',
          location: 'Old Town',
          characters: ['Hero'],
          duration: 3,
          video_prompt: 'new prompt',
          source_text: '新镜头',
        },
      ],
    })
    getProjectModelConfigMock.mockResolvedValue({ analysisModel: 'llm::analysis-1' })
    resolveInsertPanelUserInputMock.mockReturnValue('补一格分镜')
    executeAiTextStepMock.mockResolvedValue({
      text: JSON.stringify({
        shot_type: 'close-up',
        camera_move: 'static',
        description: '插入镜头',
        video_prompt: '插入镜头提示词',
        location: 'Old Town',
        characters: [{ name: 'Hero' }],
        source_text: '插入分镜文本',
        duration: 2,
      }),
      reasoning: '',
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      completion: {},
    })

    const mod = await import('@/lib/workers/text.worker')
    mod.createTextWorker()
  })

  it('REGENERATE_STORYBOARD_TEXT: storyboard 不在任务 project scope 内时显式失败', async () => {
    const processor = workerState.processor
    expect(processor).toBeTruthy()

    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValueOnce(null)
    prismaMock.novelPromotionStoryboard.findUnique.mockResolvedValueOnce(
      buildStoryboard({ id: 'storyboard-outside' }),
    )

    const job = buildJob({
      type: TASK_TYPE.REGENERATE_STORYBOARD_TEXT,
      targetId: 'storyboard-outside',
      payload: { storyboardId: 'storyboard-outside' },
    })

    await expect(processor!(job)).rejects.toThrow('Storyboard not found')
    expect(prismaMock.novelPromotionStoryboard.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'storyboard-outside',
        episode: {
          novelPromotionProject: { projectId: 'project-1' },
        },
      },
      include: {
        clip: true,
        episode: true,
      },
    })
    expect(executePhase1Mock).not.toHaveBeenCalled()
    expect(prismaMock.$transaction).not.toHaveBeenCalled()
  })

  it('INSERT_PANEL: storyboard 不在任务 project scope 内时显式失败', async () => {
    const processor = workerState.processor
    expect(processor).toBeTruthy()

    prismaMock.novelPromotionStoryboard.findFirst.mockResolvedValueOnce(null)
    prismaMock.novelPromotionStoryboard.findUnique.mockResolvedValueOnce(
      buildStoryboard({ id: 'storyboard-outside' }),
    )

    const job = buildJob({
      type: TASK_TYPE.INSERT_PANEL,
      targetId: 'storyboard-outside',
      payload: {
        storyboardId: 'storyboard-outside',
        insertAfterPanelId: 'panel-1',
      },
    })

    await expect(processor!(job)).rejects.toThrow('Storyboard not found')
    expect(prismaMock.novelPromotionStoryboard.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'storyboard-outside',
        episode: {
          novelPromotionProject: { projectId: 'project-1' },
        },
      },
      include: {
        clip: true,
        panels: {
          orderBy: { panelIndex: 'asc' },
        },
      },
    })
    expect(executeAiTextStepMock).not.toHaveBeenCalled()
    expect(prismaMock.$transaction).not.toHaveBeenCalled()
  })
})
