import { prisma } from '@/lib/prisma'
import {
  planSpeakerVoiceProviderIdBackfill,
  type SpeakerVoiceProviderIdBackfillRow,
} from '@/lib/voice/speaker-voice-provider-id-backfill'

const APPLY = process.argv.includes('--apply')

type MigrationSummary = {
  mode: 'dry-run' | 'apply'
  scanned: number
  unchanged: number
  updated: number
  unresolved: number
  applied: number
  sampleUpdates: Array<{ id: string }>
}

async function main() {
  const rows = await prisma.novelPromotionEpisode.findMany({
    select: {
      id: true,
      speakerVoices: true,
    },
    orderBy: { createdAt: 'asc' },
  }) as SpeakerVoiceProviderIdBackfillRow[]

  const plan = planSpeakerVoiceProviderIdBackfill(rows)

  let applied = 0
  if (APPLY) {
    for (const update of plan.updates) {
      await prisma.novelPromotionEpisode.update({
        where: { id: update.id },
        data: { speakerVoices: update.speakerVoices },
      })
      applied += 1
    }
  }

  const summary: MigrationSummary = {
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: plan.summary.scanned,
    unchanged: plan.summary.unchanged,
    updated: plan.summary.updated,
    unresolved: plan.summary.unresolved,
    applied,
    sampleUpdates: plan.updates.slice(0, 20).map((item) => ({ id: item.id })),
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
