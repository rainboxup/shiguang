import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireUserAuth, isErrorResponse } from '@/lib/api-auth'
import { ApiError, apiHandler } from '@/lib/api-errors'
import {
    collectManagedVoiceRefs,
    cleanupUnreferencedManagedVoices,
} from '@/lib/voice/managed-voice-cleanup'
import { resolveStoredVoiceProviderId } from '@/lib/voice/global-voice-selection'

// 获取单个角色
export const GET = apiHandler(async (
    request: NextRequest,
    context: { params: Promise<{ characterId: string }> }
) => {
    const { characterId } = await context.params

    // 🔐 统一权限验证
    const authResult = await requireUserAuth()
    if (isErrorResponse(authResult)) return authResult
    const { session } = authResult

    const character = await prisma.globalCharacter.findUnique({
        where: { id: characterId },
        include: { appearances: true }
    })

    if (!character || character.userId !== session.user.id) {
        throw new ApiError('NOT_FOUND')
    }

    return NextResponse.json({ character })
})

// 更新角色
export const PATCH = apiHandler(async (
    request: NextRequest,
    context: { params: Promise<{ characterId: string }> }
) => {
    const { characterId } = await context.params

    // 🔐 统一权限验证
    const authResult = await requireUserAuth()
    if (isErrorResponse(authResult)) return authResult
    const { session } = authResult

    const character = await prisma.globalCharacter.findUnique({
        where: { id: characterId }
    })

    if (!character || character.userId !== session.user.id) {
        throw new ApiError('FORBIDDEN')
    }

    const body = await request.json()
    const {
        name,
        aliases,
        profileData,
        profileConfirmed,
        voiceId,
        voiceType,
        voiceProvider,
        customVoiceUrl,
        folderId,
        globalVoiceId,
    } = body

    const updateData: Record<string, unknown> = {}
    if (name !== undefined) updateData.name = name.trim()
    if (aliases !== undefined) updateData.aliases = aliases
    if (profileData !== undefined) updateData.profileData = profileData
    if (profileConfirmed !== undefined) updateData.profileConfirmed = profileConfirmed
    if (voiceId !== undefined) updateData.voiceId = voiceId
    if (voiceType !== undefined) updateData.voiceType = voiceType
    if (customVoiceUrl !== undefined) updateData.customVoiceUrl = customVoiceUrl
    if (voiceProvider !== undefined) updateData.voiceProvider = voiceProvider
    if (globalVoiceId !== undefined) {
        if (globalVoiceId) {
            const boundGlobalVoice = await prisma.globalVoice.findFirst({
                where: { id: globalVoiceId, userId: session.user.id }
            })
            if (!boundGlobalVoice) {
                throw new ApiError('INVALID_PARAMS')
            }
            updateData.globalVoiceId = globalVoiceId
            updateData.voiceId = boundGlobalVoice.voiceId
            updateData.voiceType = boundGlobalVoice.voiceType
            updateData.customVoiceUrl = boundGlobalVoice.customVoiceUrl
            updateData.voiceProvider = resolveStoredVoiceProviderId({
                provider: (boundGlobalVoice as { provider?: string | null }).provider || null,
                voiceType: boundGlobalVoice.voiceType,
                voiceId: boundGlobalVoice.voiceId,
                customVoiceUrl: boundGlobalVoice.customVoiceUrl,
            })
        } else {
            updateData.globalVoiceId = null
        }
    }
    if (globalVoiceId === undefined && (voiceId !== undefined || voiceType !== undefined || customVoiceUrl !== undefined || voiceProvider !== undefined)) {
        const nextVoiceId = voiceId !== undefined ? voiceId : character.voiceId
        const nextVoiceType = voiceType !== undefined ? voiceType : character.voiceType
        const nextCustomVoiceUrl = customVoiceUrl !== undefined ? customVoiceUrl : character.customVoiceUrl
        const explicitVoiceProvider = voiceProvider !== undefined
            ? (typeof voiceProvider === 'string' ? voiceProvider : null)
            : ((character as { voiceProvider?: string | null }).voiceProvider || null)
        updateData.voiceProvider = resolveStoredVoiceProviderId({
            provider: explicitVoiceProvider,
            voiceType: typeof nextVoiceType === 'string' ? nextVoiceType : null,
            voiceId: typeof nextVoiceId === 'string' ? nextVoiceId : null,
            customVoiceUrl: typeof nextCustomVoiceUrl === 'string' ? nextCustomVoiceUrl : null,
        })
    }
    if (folderId !== undefined) {
        if (folderId) {
            const folder = await prisma.globalAssetFolder.findUnique({
                where: { id: folderId }
            })
            if (!folder || folder.userId !== session.user.id) {
                throw new ApiError('INVALID_PARAMS')
            }
        }
        updateData.folderId = folderId || null
    }

    const updatedCharacter = await prisma.globalCharacter.update({
        where: { id: characterId },
        data: updateData,
        include: { appearances: true }
    })

    return NextResponse.json({ success: true, character: updatedCharacter })
})

// 删除角色
export const DELETE = apiHandler(async (
    request: NextRequest,
    context: { params: Promise<{ characterId: string }> }
) => {
    const { characterId } = await context.params

    // 🔐 统一权限验证
    const authResult = await requireUserAuth()
    if (isErrorResponse(authResult)) return authResult
    const { session } = authResult

    const character = await prisma.globalCharacter.findUnique({
        where: { id: characterId }
    })

    if (!character || character.userId !== session.user.id) {
        throw new ApiError('FORBIDDEN')
    }

    const candidateVoiceRefs = collectManagedVoiceRefs([
        {
            provider: (character as { voiceProvider?: string | null }).voiceProvider,
            voiceId: character.voiceId,
            voiceType: character.voiceType,
        },
    ])
    await cleanupUnreferencedManagedVoices({
        voiceRefs: candidateVoiceRefs,
        scope: {
            userId: session.user.id,
            excludeGlobalCharacterId: character.id,
        },
    })

    await prisma.globalCharacter.delete({
        where: { id: characterId }
    })

    return NextResponse.json({ success: true })
})
