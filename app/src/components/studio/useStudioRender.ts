import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
/**
 * The studio's "render" tray (the client's notes of 17.12): a picture of the design by AI; the
 * design worn, on the designer's own photo; a design read from a picture; a personal element's
 * silhouette. A photo of the body leaves the phone only after the designer agreed to it.
 */
import { useCallback, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { createInspiration, getAiQuota, waitForAiJob, type AiGenerationJob, type AiJobRequest } from '@/src/api/ai'
import { uploadChatFile, type LocalFile } from '@/src/api/uploads'
import { useAppSelector } from '@/src/store/hooks'
import { getFeatureFlags } from '@/src/api/visualization'
import { pickTryOnPhoto, takeTryOnPhoto } from '@/src/lib/chatAttachments'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { forgetLoosePhoto, rememberLoosePhoto, removeLoosePhoto } from '@/src/lib/loosePhoto'
import { mediaUrl } from '@/src/lib/media'
import { aiQuotaMessage } from '@/src/lib/plans'
import type { StudioItemType } from '@/src/lib/studioParams'
import { useTranslation, type TranslationKey } from '@/src/i18n'

/** How the body is to be photographed, by the piece. */
const PHOTO_HOW: Record<StudioItemType, TranslationKey> = {
  RING: 'renderPhotoRing',
  EARRINGS: 'renderPhotoEarrings',
  NECKLACE: 'renderPhotoNecklace',
  BRACELET: 'renderPhotoBracelet',
}

/** Whether photos of the designer may go to the AI provider (the server's flag). */
const BODY_PHOTO_FLAG = 'ai_body_photo'

/** The picture the tray works from: the designer's photo (still on the phone), or a picture on the server. */
export type RenderPicture = { uri: string; body: LocalFile } | { uri: string; uploadId: string }

export type StudioRenderOptions = {
  designId: string | undefined
  itemType: StudioItemType
  /** Saves what the model shows (the server reads the saved design); false: it could not be saved. */
  save: () => Promise<boolean>
  /** A finished picture, kept as the design's inspiration picture. */
  onPicture: (job: AiGenerationJob) => Promise<void>
  /** An inspiration picture the designer chose: kept with the design; false: it could not be. */
  onChosen: (uploadId: string) => Promise<boolean>
  /** A design read from a picture: shown on the model, undoable. */
  onParameters: (parameters: Record<string, unknown>) => void
  onOutline: (outline: number[][][]) => void
  /** The photo placed by hand on the phone, without AI. */
  onPlaceByHand: (photo: LocalFile) => void
  /** A finished picture, shown large. */
  onShow: (uri: string) => void
  onPlans: () => void
  /** Remembers a job until what it made was received (the wait may end first, or the screen be left). */
  remember: (jobId: string) => Promise<void>
  received: (jobId: string) => Promise<void>
  /** Whether the studio is still open. */
  here: () => boolean
}

type Button<T> = { text: string; value: T; style?: 'cancel' | 'destructive' }
/** A question on the phone's own dialog; null when it is closed. */
function ask<T>(title: string, body: string, buttons: Button<T>[]): Promise<T | null> {
  return new Promise((resolve) =>
    Alert.alert(
      title,
      body,
      buttons.map(({ text, value, style }) => ({ text, style, onPress: () => resolve(style === 'cancel' ? null : value) })),
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  )
}

export function useStudioRender(options: StudioRenderOptions) {
  const { t, locale } = useTranslation()
  const adult = useAppSelector((s) => s.auth.age?.status === 'ADULT')
  const latest = useRef(options)
  latest.current = options
  const [picture, setPicture] = useState<RenderPicture | null>(null)
  const [prompt, setPrompt] = useState('')
  const [working, setWorking] = useState(false)
  /** One creation at a time, from the first question to the end. */
  const running = useRef(false)

  const fail = useCallback((err: unknown) => {
    const code = apiErrorCode(err)
    const title = t('trayRender')
    if (code === 'AI_JOB_IN_PROGRESS') return Alert.alert(title, t('studioInspirationStillRunning'))
    if (code === 'AI_NOT_CONFIGURED') return Alert.alert(title, t('studioInspirationUnavailable'))
    if (code === 'AI_PHOTO_ADULTS_ONLY') return Alert.alert(title, t('renderAdultsOnly'))
    const quota = aiQuotaMessage(err, locale)
    if (quota) {
      Alert.alert(title, quota.message, [
        { text: t('cancel'), style: 'cancel' },
        ...(quota.upgrade && canSellSubscriptions() ? [{ text: t('studioPaywallCta'), onPress: () => latest.current.onPlans() }] : []),
      ])
      return
    }
    Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioInspirationGenerateFailed'))
  }, [locale, t])

  /** What it costs and what is left, and what is sent where; made only once confirmed. */
  const confirm = async (): Promise<boolean> => {
    const remaining = await getAiQuota().then((quota) => quota.remaining, () => undefined)
    if (remaining === 0) {
      if (!canSellSubscriptions()) {
        Alert.alert(t('studioAiNoQuotaTitle'), t('renderLimitReached'))
        return false
      }
      const plans = await ask(t('studioAiNoQuotaTitle'), t('studioAiNoQuotaBody'), [
        { text: t('cancel'), value: false, style: 'cancel' },
        { text: t('studioAiNoQuotaCta'), value: true },
      ])
      if (plans) latest.current.onPlans()
      return false
    }
    const balance = typeof remaining === 'number' ? `${t('studioAiConfirmBalance').replace('{{n}}', String(remaining))}\n\n` : ''
    return (
      (await ask(t('studioAiConfirmTitle'), `${balance}${t('studioAiConfirmIllustration')}\n\n${t('studioAiConfirmProvider')}`, [
        { text: t('cancel'), value: false, style: 'cancel' },
        { text: t('studioAiConfirmCta'), value: true },
      ])) === true
    )
  }

  /** Runs one creation to its end; null when it did not finish well (the designer was told). */
  const run = async (payload: AiJobRequest): Promise<AiGenerationJob | null> => {
    const queued = await createInspiration(payload)
    await latest.current.remember(queued.id)
    const job = await waitForAiJob(queued.id)
    // Left meanwhile: the next visit to the design receives it.
    if (!latest.current.here()) return null
    if (job.status === 'SUCCEEDED') {
      // A picture of the design is received once it is attached to it (onPicture).
      if (job.kind && job.kind !== 'DESIGN') await latest.current.received(job.id)
      return job
    }
    if (job.status === 'QUEUED' || job.status === 'RUNNING') Alert.alert(t('trayRender'), t('studioInspirationStillRunning'))
    else Alert.alert(t('authErrorTitle'), t('studioInspirationGenerateFailed'))
    return null
  }

  const guarded = async (work: () => Promise<void>) => {
    if (running.current) return
    running.current = true
    try {
      await work()
    } catch (err) {
      fail(err)
    } finally {
      running.current = false
      setWorking(false)
    }
  }

  const show = async (job: AiGenerationJob | null) => {
    if (!job) return
    const uri = mediaUrl(job.outputUrl)
    if (job.kind !== 'WORN') {
      await latest.current.onPicture(job)
      if (uri && job.outputUploadId) setPicture({ uri, uploadId: job.outputUploadId })
    }
    if (uri) latest.current.onShow(uri)
  }

  /** The designer's photo: sent only with their agreement to it, given here, each time. */
  const worn = async (photo: LocalFile) => {
    // Not open yet (or not known to be): placed by hand, on our own server.
    const flags = await getFeatureFlags().catch(() => null)
    if (!adult || flags?.[BODY_PHOTO_FLAG] !== true) return latest.current.onPlaceByHand(photo)
    const agreed = await ask(t('renderConsentTitle'), t('renderConsentBody'), [
      { text: t('cancel'), value: 'no' as const, style: 'cancel' },
      { text: t('renderByHand'), value: 'hand' as const },
      { text: t('renderConsentAgree'), value: 'agree' as const },
    ])
    if (agreed === 'hand') return latest.current.onPlaceByHand(photo)
    if (agreed !== 'agree' || !(await confirm())) return
    setWorking(true)
    if (!(await latest.current.save())) return
    const upload = await uploadChatFile(photo, undefined, 'body')
    await rememberLoosePhoto(upload.id)
    let job: AiGenerationJob | null
    try {
      job = await run({ designId: latest.current.designId, prompt: words('renderWornPrompt'), kind: 'WORN', photoUploadId: upload.id, photoConsent: true })
      // The server deletes it when the creation ends.
      await forgetLoosePhoto()
    } catch (err) {
      // Refused: nothing uses the photo, so it does not stay on the server.
      await removeLoosePhoto()
      throw err
    }
    await show(job)
  }

  /** What the designer wrote, else the usual request. */
  const words = (otherwise: TranslationKey) => (prompt.trim().length >= 3 ? prompt.trim() : t(otherwise)).slice(0, 500)

  /** "הפקה": a picture, of the design or of the design worn. */
  const generate = () =>
    guarded(async () => {
      if (picture && 'body' in picture) return worn(picture.body)
      if (!picture && prompt.trim().length < 3) {
        Alert.alert(t('trayRender'), t('renderNeedPrompt'))
        return
      }
      if (!(await confirm())) return
      setWorking(true)
      if (!(await latest.current.save())) return
      await show(
        await run({
          designId: latest.current.designId,
          prompt: words('studioInspirationPhotoPrompt'),
          kind: 'DESIGN',
          // The picture shown beside the words, and only it.
          ...(picture && 'uploadId' in picture ? { photoUploadId: picture.uploadId } : {}),
        }),
      )
    })

  /** "ערוך": the design built on the model from the picture, as near as the studio's parts allow. */
  const edit = () =>
    guarded(async () => {
      if (!picture || !('uploadId' in picture)) {
        Alert.alert(t('trayRender'), t('renderEditNeedsPicture'))
        return
      }
      const sure = await ask(t('renderEditTitle'), t('renderEditBody'), [
        { text: t('cancel'), value: false, style: 'cancel' },
        { text: t('renderEditCta'), value: true },
      ])
      if (!sure || !(await confirm())) return
      setWorking(true)
      if (!(await latest.current.save())) return
      const job = await run({ designId: latest.current.designId, prompt: words('studioInspirationPhotoPrompt'), kind: 'EDIT', photoUploadId: picture.uploadId })
      if (job?.result?.parameters) latest.current.onParameters(job.result.parameters)
    })

  /** A personal element from words: its silhouette, cut in the piece's own metal. */
  const makeElement = (description: string) =>
    guarded(async () => {
      if (description.trim().length < 2) {
        Alert.alert(t('trayPersonal'), t('elementNeedPrompt'))
        return
      }
      if (!(await confirm())) return
      setWorking(true)
      const job = await run({ designId: latest.current.designId, prompt: description.trim().slice(0, 200).padEnd(3, '.'), kind: 'ELEMENT' })
      if (job?.result?.outline) latest.current.onOutline(job.result.outline)
    })

  const take = async (camera: boolean) => {
    const how = t(PHOTO_HOW[options.itemType])
    const choice = await ask(t('renderPhotoTitle'), camera ? how : `${how}\n\n${t('renderGalleryBody')}`, [
      { text: t('cancel'), value: 'no' as const, style: 'cancel' },
      ...(camera ? [] : [{ text: t('renderGalleryIdea'), value: 'idea' as const }]),
      { text: t(camera ? 'studioTryOnCamera' : 'renderGalleryBodyCta'), value: 'body' as const },
    ])
    if (!choice || choice === 'no') return false
    try {
      const file = camera ? await takeTryOnPhoto() : await pickTryOnPhoto()
      if (!file) return false
      if (choice === 'body') {
        setPicture({ uri: file.uri, body: file })
        return true
      }
      setWorking(true)
      const upload = await uploadChatFile(file)
      if (!(await latest.current.onChosen(upload.id))) return false
      setPicture({ uri: file.uri, uploadId: upload.id })
      return true
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed'))
      return false
    } finally {
      // A creation may be running meanwhile.
      setWorking(running.current)
    }
  }

  return { picture, setPicture, prompt, setPrompt, working, generate, edit, makeElement, take }
}
