import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { uploadObject, generateUniqueKey, getSignedUrl } from '@/lib/storage'
import { requireUserAuth, isErrorResponse } from '@/lib/api-auth'
import { apiHandler, ApiError } from '@/lib/api-errors'
import { getProviderConfig } from '@/lib/api-config'
import { parseModelKeyStrict } from '@/lib/model-config-contract'
import {
    cloneRainboxsVoiceFromUpload,
} from '@/lib/providers/rainboxs-voice-clone'
import {
    isRainboxsProvider,
    RAINBOXS_DEFAULT_BASE_URL,
    RAINBOXS_VOICE_DESIGN_MODEL_IDS,
} from '@/lib/providers/rainboxs'

function resolveRainboxsCloneModelId(audioModel: string | null | undefined): string {
    const parsed = parseModelKeyStrict(audioModel)
    if (!parsed) return 'speech-2.8-turbo'
    if (!isRainboxsProvider({ id: parsed.provider })) return 'speech-2.8-turbo'
    return parsed.modelId.startsWith('speech-') ? parsed.modelId : 'speech-2.8-turbo'
}

function shouldUseRainboxsVoiceClone(voiceDesignModel: string | null | undefined): boolean {
    const parsed = parseModelKeyStrict(voiceDesignModel)
    if (!parsed) return false
    if (!isRainboxsProvider({ id: parsed.provider })) return false
    return RAINBOXS_VOICE_DESIGN_MODEL_IDS.has(parsed.modelId)
}

/**
 * POST /api/asset-hub/voices/upload
 * 上传音频文件到音色库
 */
export const POST = apiHandler(async (request: NextRequest) => {
    // 🔐 统一权限验证
    const authResult = await requireUserAuth()
    if (isErrorResponse(authResult)) return authResult
    const { session } = authResult

    const formData = await request.formData()
    const file = formData.get('file') as File
    const name = formData.get('name') as string
    const folderId = formData.get('folderId') as string | null
    const description = formData.get('description') as string | null

    if (!file) {
        throw new ApiError('INVALID_PARAMS')
    }

    if (!name || !name.trim()) {
        throw new ApiError('INVALID_PARAMS')
    }

    // 支持的音频类型
    const audioTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/m4a', 'audio/x-m4a', 'audio/aac']
    const isAudioFile = audioTypes.includes(file.type) || file.name.match(/\.(mp3|wav|ogg|m4a|aac)$/i)

    if (!isAudioFile) {
        throw new ApiError('INVALID_PARAMS')
    }

    // 验证 folderId（如果提供）
    if (folderId) {
        const folder = await prisma.globalAssetFolder.findUnique({
            where: { id: folderId }
        })
        if (!folder || folder.userId !== session.user.id) {
            throw new ApiError('INVALID_PARAMS')
        }
    }

    const preference = await prisma.userPreference.findUnique({
        where: { userId: session.user.id },
        select: {
            voiceDesignModel: true,
            audioModel: true,
        }
    })

    if (shouldUseRainboxsVoiceClone(preference?.voiceDesignModel)) {
        const parsedVoiceDesignModel = parseModelKeyStrict(preference?.voiceDesignModel)
        if (!parsedVoiceDesignModel) {
            throw new Error('RAINBOXS_VOICE_CLONE_MODEL_INVALID')
        }

        const providerConfig = await getProviderConfig(session.user.id, parsedVoiceDesignModel.provider)
        const cloneResult = await cloneRainboxsVoiceFromUpload({
            apiKey: providerConfig.apiKey,
            baseUrl: providerConfig.baseUrl || RAINBOXS_DEFAULT_BASE_URL,
            modelId: resolveRainboxsCloneModelId(preference?.audioModel),
            sourceFile: file,
            userId: session.user.id,
            voiceName: name.trim(),
            previewText: name.trim(),
        })

        const voice = await prisma.globalVoice.create({
            data: {
                userId: session.user.id,
                folderId: folderId || null,
                name: name.trim(),
                description: description?.trim() || null,
                provider: parsedVoiceDesignModel.provider,
                voiceId: cloneResult.voiceId,
                voiceType: 'rainboxs-designed',
                customVoiceUrl: cloneResult.previewAudioStorageKey,
                voicePrompt: null,
                gender: null,
                language: 'zh'
            }
        })

        return NextResponse.json({
            success: true,
            voice: {
                ...voice,
                provider: voice.provider,
                customVoiceUrl: getSignedUrl(cloneResult.previewAudioStorageKey, 7 * 24 * 3600)
            }
        })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const audioExt = file.name.split('.').pop()?.toLowerCase() || 'mp3'

    // 上传到 COS
    const key = generateUniqueKey(`voices/${session.user.id}/${Date.now()}`, audioExt)
    const cosUrl = await uploadObject(buffer, key)

    // 创建音色记录
    const voice = await prisma.globalVoice.create({
        data: {
            userId: session.user.id,
            folderId: folderId || null,
            name: name.trim(),
            description: description?.trim() || null,
            provider: 'fal',
            voiceId: null,
            voiceType: 'uploaded',
            customVoiceUrl: cosUrl,
            voicePrompt: null,
            gender: null,
            language: 'zh'
        }
    })

    // 签名 URL
    const signedUrl = getSignedUrl(cosUrl, 7 * 24 * 3600)

    return NextResponse.json({
        success: true,
        voice: {
            ...voice,
            provider: voice.provider,
            customVoiceUrl: signedUrl
        }
    })
})
