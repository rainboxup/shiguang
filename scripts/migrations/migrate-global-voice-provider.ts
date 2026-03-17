import { prisma } from '@/lib/prisma'
import {
  planGlobalVoiceProviderBackfill,
  type GlobalVoiceProviderBackfillRow,
} from '@/lib/voice/global-voice-provider-backfill'

const APPLY = process.argv.includes('--apply')

type MigrationSummary = {
  mode: 'dry-run' | 'apply'
  scanned: number
  unchanged: number
  updated: number
  unresolved: number
  applied: number
  sampleUpdates: Array<{ id: string; provider: string }>
  sampleUnresolvedIds: string[]
}

async function main() {
  const rows = await prisma.globalVoice.findMany({
    select: {
      id: true,
      provider: true,
      voiceId: true,
      voiceType: true,
      customVoiceUrl: true,
    },
    orderBy: { createdAt: 'asc' },
  }) as GlobalVoiceProviderBackfillRow[]

  const plan = planGlobalVoiceProviderBackfill(rows)

  let applied = 0
  if (APPLY) {
    for (const update of plan.updates) {
      await prisma.globalVoice.update({
        where: { id: update.id },
        data: { provider: update.provider },
      })
      applied += 1
    }
  }

  const unresolvedIds = rows
    .filter((row) => !row.provider && !plan.updates.some((item) => item.id === row.id))
    .map((row) => row.id)

  const summary: MigrationSummary = {
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: plan.summary.scanned,
    unchanged: plan.summary.unchanged,
    updated: plan.summary.updated,
    unresolved: plan.summary.unresolved,
    applied,
    sampleUpdates: plan.updates.slice(0, 20),
    sampleUnresolvedIds: unresolvedIds.slice(0, 20),
  }

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
}

main()
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}\n`)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
