import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native'
// The panel scrolls in the gesture handler's system, so an add chip's long-press drag takes the touch from it.
import { ScrollView } from 'react-native-gesture-handler'
import { useNavigation, usePreventRemove, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import {
  StudioViewer,
  type StudioDropResult,
  type StudioPlacementEvent,
  type StudioViewerHandle,
} from '@/src/components/studio/StudioViewer'
import { StudioTabBar, type StudioTabId } from '@/src/components/studio/StudioTabBar'
import { StudioSizePanel } from '@/src/components/studio/StudioSizePanel'
import { StudioMetalPanel } from '@/src/components/studio/StudioMetalPanel'
import { StudioSettingPanel, offeredSettingCodes } from '@/src/components/studio/StudioSettingPanel'
import { StudioStonePanel } from '@/src/components/studio/StudioStonePanel'
import { StudioElementPanel } from '@/src/components/studio/StudioElementPanel'
import { StudioInspirationPanel } from '@/src/components/studio/StudioInspirationPanel'
import { StudioPlacementControls } from '@/src/components/studio/StudioPlacementControls'
import { TryOnPlacement } from '@/src/components/studio/TryOnPlacement'
import { BrandButton } from '@/src/components/ui/BrandButton'
import { ErrorState } from '@/src/components/ui/ErrorState'
import { ChatImageViewer } from '@/src/components/chats/ChatImageViewer'
import { finishDesign, getDesign, shareDesign, unlockDesign, updateDesign } from '@/src/api/designs'
import { canRedo, canUndo, emptyHistory, recordState, redoState, undoState, type History } from '@/src/lib/studioHistory'
import { clearLocalDraft, readLocalDraft, saveLocalDraft } from '@/src/lib/studioLocalDraft'
import { createInspiration, getAiQuota, listAiJobs, reportAiJob, waitForAiJob, type AiGenerationJob } from '@/src/api/ai'
import { StudioAiHistory } from '@/src/components/studio/StudioAiHistory'
import { createRenderJob, waitForRenderJob, type RenderExportFormat } from '@/src/api/renderJobs'
import { createVisualizationJob, getFeatureFlags, getTryOnOverlay } from '@/src/api/visualization'
import { getMyEntitlements } from '@/src/api/subscriptions'
import {
  CATEGORY_CODE,
  listElements,
  listMetals,
  listSettings,
  listStones,
  listWizardSizeCharts,
} from '@/src/api/masterData'
import { deleteUpload, uploadChatFile } from '@/src/api/uploads'
import { linkForUpload, mediaUrl } from '@/src/lib/media'
import { attachedAiJob, rememberPendingAiJob, takeFinishedAiJob } from '@/src/lib/pendingAiJobs'
import { pickChatPhoto, pickTryOnPhoto, takeTryOnPhoto } from '@/src/lib/chatAttachments'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { aiQuotaMessage } from '@/src/lib/plans'
import { isDesignReadOnly } from '@/src/lib/designActions'
import { jobRefusal, tryOnGate, withPhotoRemovedOnRefusal } from '@/src/lib/tryOn'
import { tryOnRequestPlacement, type TryOnPlacementValue, type TryOnView } from '@/src/lib/tryOnPlacement'
import {
  FALLBACK_METALS,
  STUDIO_MAX_ELEMENTS,
  STUDIO_MAX_STONES,
  WRIST_MAX_CM,
  WRIST_MIN_CM,
  addElement,
  bandWidthConflict,
  centreHeadCode,
  changedDrafts,
  copyStepDeg,
  duplicateElement,
  duplicateStone,
  stonesOverlapping,
  mirrorStone,
  resetPiece,
  elementPayload,
  elementsFromParameters,
  grabbableElements,
  grabbableStones,
  hasCentreHead,
  inspirationUploadFromParameters,
  shownHeadCode,
  isNecklaceLength,
  itemControls,
  metalFromParameters,
  metalPayload,
  noteFromParameters,
  pieceRadiusMm,
  AUTO_PLACEMENT,
  ringChartDiameterMm,
  settingFromParameters,
  settingSetsBand,
  settingPayload,
  shownAngleDeg,
  sizeFromParameters,
  sizePayload,
  stonePayload,
  stonesFromParameters,
  viewerParameters,
  withDraggedPlacement,
  withGeneratedInspiration,
  type StudioBand,
  type StudioElement,
  type StudioMetal,
  type StudioSetting,
  type StudioSize,
  type StudioStone,
} from '@/src/lib/studioParams'
import { elementDef, settingDef } from '@/src/lib/jewelryCatalog.generated'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useAppSelector } from '@/src/store/hooks'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'
import type { DesignerTabParamList, HomeStackParamList, JewelryCategory } from '@/src/navigation/types'
import type { DesignDetail } from '@/src/types/api'

type Nav = NativeStackNavigationProp<HomeStackParamList, 'DesignStudio'>
type TabNav = BottomTabNavigationProp<DesignerTabParamList>
type Route = RouteProp<HomeStackParamList, 'DesignStudio'>

/** How often (ms) at most the model is told where an element carried over it would go. */
const DROP_HOVER_MS = 50

const TAB_TITLE: Record<StudioTabId, TranslationKey> = {
  size: 'studioTabSize',
  metal: 'studioTabMetal',
  setting: 'studioTabSetting',
  stone: 'studioTabStone',
  elements: 'studioTabElements',
  inspiration: 'studioTabInspiration',
}

/** Before the try-on asks for a photo: whose hand / ear / neck to photograph (notes of 24.11). */
const TRY_ON_INTRO: Record<'RING' | 'NECKLACE' | 'BRACELET' | 'EARRINGS', TranslationKey> = {
  RING: 'studioTryOnIntroRing',
  EARRINGS: 'studioTryOnIntroEarrings',
  NECKLACE: 'studioTryOnIntroNecklace',
  BRACELET: 'studioTryOnIntroBracelet',
}

/** Each panel's "?": what to do there and what comes next (the client's notes of 23.11). */
const TAB_HELP: Record<StudioTabId, { title: TranslationKey; body: TranslationKey }> = {
  size: { title: 'studioHelpSizeTitle', body: 'studioHelpSizeBody' },
  metal: { title: 'studioHelpMetalTitle', body: 'studioHelpMetalBody' },
  setting: { title: 'studioHelpSettingTitle', body: 'studioHelpSettingBody' },
  stone: { title: 'studioHelpStoneTitle', body: 'studioHelpStoneBody' },
  elements: { title: 'studioHelpElementsTitle', body: 'studioHelpElementsBody' },
  inspiration: { title: 'studioHelpInspirationTitle', body: 'studioHelpInspirationBody' },
}

/** The first design step: the band (its width and size); earrings have none, so the metal. */
function firstTab(itemType: string): StudioTabId {
  return itemType === 'EARRINGS' ? 'metal' : 'size'
}

function itemTypeCode(code: string | undefined): 'RING' | 'NECKLACE' | 'BRACELET' | 'EARRINGS' {
  if (code === 'NECKLACE' || code === 'BRACELET' || code === 'EARRINGS' || code === 'RING') return code
  return CATEGORY_CODE.ring
}

function jewelryCategory(code: string | undefined): JewelryCategory {
  if (code === 'NECKLACE') return 'necklace'
  if (code === 'BRACELET') return 'bracelet'
  if (code === 'EARRINGS') return 'earrings'
  return 'ring'
}

/** What the model shows, for undo / redo: every tab's value. */
type StudioSnapshot = {
  size: StudioSize
  metal: StudioMetal
  setting: StudioSetting
  stones: StudioStone[]
  elements: StudioElement[]
}

const sameSnapshot = (a: StudioSnapshot, b: StudioSnapshot) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Figma 3D wizard: the piece built from its parameters + six live tabs. PATCH parameters on סיימתי.
 * Inspiration generate is the only path that creates an AI job (an inspiration picture).
 * A completed design (accepted quote) opens in view mode: no edit tabs, nothing is saved.
 */
export function DesignStudioScreen() {
  const { t, locale } = useTranslation()
  const navigation = useNavigation<Nav>()
  const tabNavigation = navigation.getParent<TabNav>()
  const route = useRoute<Route>()
  const insets = useSafeAreaInsets()
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const [tab, setTab] = useState<StudioTabId | null>(null)
  const [sizeDraft, setSizeDraft] = useState<StudioSize | null>(null)
  const [metalDraft, setMetalDraft] = useState<StudioMetal | null>(null)
  const [settingDraft, setSettingDraft] = useState<StudioSetting | null>(null)
  // The setting as it was when the stone tab opened: the band's stones are changed there, so
  // "ביטול" in that tab puts the setting back too.
  const settingAtStoneTab = useRef<StudioSetting | null>(null)
  // The stones as they were when the setting tab opened: the centre stone is moved there with its
  // head (the meeting of 7.12), so "ביטול" in that tab puts the stones back too.
  const stonesAtSettingTab = useRef<StudioStone[] | null>(null)
  // A ring size typed in the size tab that is not one: "סיימתי" waits for a size that is.
  const [customSizeInvalid, setCustomSizeInvalid] = useState(false)
  const [stonesDraft, setStonesDraft] = useState<StudioStone[] | null>(null)
  const [elementsDraft, setElementsDraft] = useState<StudioElement[] | null>(null)
  /** The stone / element open in its tab, and whether a drag on the model moves it. */
  const [stoneIndex, setStoneIndex] = useState(0)
  const [elementIndex, setElementIndex] = useState(0)
  const [moving, setMoving] = useState(false)
  const [noteDraft, setNoteDraft] = useState<string | null>(null)
  const [jewelerNotesDraft, setJewelerNotesDraft] = useState<string | null>(null)
  const [inspirationUploadDraft, setInspirationUploadDraft] = useState<string | null>(null)
  /** Signed link of the picture just uploaded or generated (the saved design carries inspirationUrl). */
  const [inspirationLink, setInspirationLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewUri, setPreviewUri] = useState<string | null>(null)
  /** The photo being placed for a try-on (uploaded; removed again if the designer cancels). */
  const [tryOnPhoto, setTryOnPhoto] = useState<{ uri: string; uploadId: string } | null>(null)
  /** "העיצוב שלך נשמר בהצלחה!" a moment after a save (the client's images §10). */
  const [savedNotice, setSavedNotice] = useState(false)
  /** The AI pictures made for the design, shown in the inspiration tab (the client's images §3). */
  const [aiJobs, setAiJobs] = useState<AiGenerationJob[]>([])
  /** What the model has shown, for undo / redo (the client's design experience, images §1). */
  const [history, setHistory] = useState<History<StudioSnapshot>>(emptyHistory)

  const load = useCallback(
    (signal: AbortSignal) => getDesign(route.params.designId, signal),
    [route.params.designId],
  )
  const { data: design, error, retry, refresh } = useAsyncData(load, {
    deps: [accessToken, route.params.designId],
  })
  const metalsQuery = useAsyncData((signal) => listMetals(signal), { deps: [] })
  const settingsQuery = useAsyncData((signal) => listSettings(signal), { deps: [] })
  const stonesQuery = useAsyncData((signal) => listStones(signal), { deps: [] })
  const elementsQuery = useAsyncData((signal) => listElements(signal), { deps: [] })
  const chartsQuery = useAsyncData(
    (signal) => listWizardSizeCharts(itemTypeCode(design?.itemType?.code), signal),
    { deps: [design?.itemType?.code], immediate: Boolean(design?.itemType?.code) },
  )

  const parameters = design?.parameters ?? {}
  const itemType = itemTypeCode(design?.itemType?.code)
  const readOnly = design ? isDesignReadOnly(design) : false
  const sizeLocked = Boolean(design?.lockedFields?.includes('size'))
  const savedSize = sizeFromParameters(parameters)
  const previewSize = sizeDraft ?? savedSize
  const previewSetting = settingDraft ?? settingFromParameters(itemType, parameters)
  const previewNote = noteDraft ?? noteFromParameters(parameters)
  const previewJewelerNotes = jewelerNotesDraft ?? design?.jewelerNotes ?? ''
  const previewInspiration = inspirationUploadDraft ?? inspirationUploadFromParameters(parameters)
  // The link that serves the picture in use: the design's own (signed again at each load) once it is
  // saved, else the one kept from the upload / generation.
  const inspirationUri = mediaUrl(linkForUpload(previewInspiration, design?.inspirationUrl, inspirationLink))
  // Live check of the server rules: a ring band no narrower than the chosen setting's minimum, and
  // no side stones on a split shank.
  const previewStones = stonesDraft ?? stonesFromParameters(parameters)
  const bandConflict =
    bandWidthConflict(itemType, previewSize.bandWidthMm, previewSetting, settingsQuery.data ?? [], locale === 'en' ? 'en' : 'he', previewStones) ??
    (itemType === 'RING' && previewSize.shankStyle === 'SPLIT' && settingSetsBand(previewSetting, parameters, itemType)
      ? { message: t('studioSplitShankNoBand') }
      : null)
  // A size typed in that is not one: the size panel says so under the field itself.
  const sizeTypedConflict = tab === 'size' && customSizeInvalid ? { message: t('sizeCustomInvalid') } : null
  // In the stone tab, a stone's own head the band is too narrow for (the client's notes of 7.12, note 15).
  const stoneHeadConflict =
    tab === 'stone'
      ? bandWidthConflict(itemType, previewSize.bandWidthMm, { headCode: 'NONE', band: null }, settingsQuery.data ?? [], locale === 'en' ? 'en' : 'he', previewStones)
      : null
  // What the 3D viewer builds: the saved design with the open tab's choices applied.
  const previewParameters = useMemo(
    () =>
      viewerParameters(itemType, design?.parameters, {
        size: sizeDraft,
        metal: metalDraft,
        setting: settingDraft,
        stones: stonesDraft,
        elements: elementsDraft,
      }),
    [itemType, design?.parameters, sizeDraft, metalDraft, settingDraft, stonesDraft, elementsDraft],
  )
  // The ring's band of small stones, if any: its style is chosen in the setting tab, its stones in
  // the stone tab (a section of their own).
  const bandDef = itemType === 'RING' && previewSetting.band ? settingDef(previewSetting.band.settingCode) : undefined
  const bandName = bandDef ? (locale === 'en' ? bandDef.labelEn : bandDef.labelHe) : null
  const onBandChange = (band: StudioBand) =>
    setSettingDraft((current) => ({ ...(current ?? settingFromParameters(itemType, parameters)), band }))
  const chartDiameter = ringChartDiameterMm(chartsQuery.data ?? [], previewSize)
  // Stones that go into one another (the client's professional rules, images §2): said in her
  // words in the stone and setting tabs, and nothing is saved until they are apart.
  const overlap = stonesOverlapping(itemType, previewStones, previewParameters, pieceRadiusMm(itemType, previewSize, chartDiameter, AUTO_PLACEMENT))
  // A design saved with stones touching before the rule (or by an older studio) is told, not held:
  // only a new overlap waits for the stones to be apart.
  const savedOverlap = stonesOverlapping(
    itemType,
    stonesFromParameters(parameters),
    parameters,
    pieceRadiusMm(itemType, savedSize, ringChartDiameterMm(chartsQuery.data ?? [], savedSize), AUTO_PLACEMENT),
  )
  const overlapMessage = overlap
    ? `${t('studioStoneDoesNotFit')} ${t('studioStonesOverlap').replace('{{a}}', String(overlap[0] + 1)).replace('{{b}}', String(overlap[1] + 1))}`
    : null
  const overlapConflict = overlapMessage && !savedOverlap ? { message: overlapMessage } : null
  const overlapNotice = overlapMessage && savedOverlap && (tab === 'size' || tab === 'stone' || tab === 'setting') ? overlapMessage : null
  const panelConflict =
    sizeTypedConflict ??
    (tab === 'size' ? bandConflict : tab === 'setting' ? bandConflict ?? overlapConflict : tab === 'stone' ? stoneHeadConflict ?? overlapConflict : stoneHeadConflict)
  const stonesCount = Array.isArray(previewParameters.stones) ? previewParameters.stones.length : 0

  const metals =
    (metalsQuery.data ?? []).length > 0 ? (metalsQuery.data ?? []) : FALLBACK_METALS
  // What the server offers (an admin can turn items off); empty while loading = the whole catalogue.
  const offeredStones = (stonesQuery.data ?? []).map((stone) => stone.code)
  const offeredElements = (elementsQuery.data ?? []).map((element) => element.code)

  /** A text element (a name, a date) needs its text before it can be saved. */
  const missingText = (list: StudioElement[] | null): string | null => {
    const empty = (list ?? []).find((element) => elementDef(element.elementCode)?.text && !element.text)
    if (!empty) return null
    const def = elementDef(empty.elementCode)
    const name = def ? (locale === 'en' ? def.labelEn : def.labelHe) : ''
    return t('studioElementTextNeeded').replace('{{name}}', name)
  }

  const onPlacement = (event: StudioPlacementEvent) => {
    if (event.kind === 'stone') setStonesDraft((current) => (current ? withDraggedPlacement(current, event.index, event) : current))
    else setElementsDraft((current) => (current ? withDraggedPlacement(current, event.index, event) : current))
  }
  // The elements tab (the notes of 1.12): a touch on the model selects an element and moves those
  // standing on their own (not in a fixed place); elsewhere it turns the view.
  const grabElements = useMemo(
    () => (tab === 'elements' && elementsDraft ? grabbableElements(itemType, elementsDraft, previewParameters) : null),
    [tab, elementsDraft, itemType, previewParameters],
  )
  // The stone tab, and the setting tab for the centre stone in its head (the meeting of 7.12, note
  // 17): a touch on a stone selects it, and a drag moves it with its head.
  const headStone =
    tab === 'setting' && stonesDraft?.[0] && hasCentreHead(itemType, previewParameters) && itemControls(itemType, 'STONE', 0, previewParameters).angle
      ? stonesDraft[0]
      : null
  const grabStones = useMemo(
    () => (tab === 'stone' && stonesDraft ? grabbableStones(itemType, stonesDraft, previewParameters) : headStone ? [0] : null),
    [tab, stonesDraft, itemType, previewParameters, headStone],
  )
  // The centre head taken away in the setting tab ends dragging it: choosing a head again does not
  // move the stone by itself.
  useEffect(() => {
    if (tab === 'setting' && !headStone && moving) setMoving(false)
  }, [tab, headStone, moving])
  const onSelectStone = (index: number) => {
    if (tab !== 'stone') return
    setStoneIndex(index)
    setMoving(false)
  }

  // An element dragged from the list onto the model: where the screen and the model are in the
  // window (measured when the drag starts), whether the finger is over the model, and the element
  // whose drop the model is placing.
  const viewerHandle = useRef<StudioViewerHandle>(null)
  const rootRef = useRef<View>(null)
  const viewerSlotRef = useRef<View>(null)
  type Frame = { x: number; y: number; width: number; height: number }
  const listDrag = useRef<{ code: string; root: Frame | null; frame: Frame | null; over: boolean; hoverAt: number } | null>(null)
  const pendingDrop = useRef<string | null>(null)
  const [dragLabel, setDragLabel] = useState<string | null>(null)
  const dragPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current
  const inFrame = (frame: Frame | null, x: number, y: number): frame is Frame =>
    frame != null && x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height

  const onElementDragStart = (code: string) => {
    const drag = { code, root: null as Frame | null, frame: null as Frame | null, over: false, hoverAt: 0 }
    listDrag.current = drag
    rootRef.current?.measureInWindow((x, y, width, height) => {
      drag.root = { x, y, width, height }
    })
    viewerSlotRef.current?.measureInWindow((x, y, width, height) => {
      drag.frame = { x, y, width, height }
    })
    const def = elementDef(code)
    setDragLabel(def ? (locale === 'en' ? def.labelEn : def.labelHe) : code)
  }
  const onElementDragMove = (x: number, y: number) => {
    const drag = listDrag.current
    if (!drag) return
    dragPos.setValue({ x: x - (drag.root?.x ?? 0), y: y - (drag.root?.y ?? 0) })
    if (inFrame(drag.frame, x, y)) {
      // Where it would go, on the model: at most every DROP_HOVER_MS.
      const now = Date.now()
      if (!drag.over || now - drag.hoverAt >= DROP_HOVER_MS) {
        drag.hoverAt = now
        viewerHandle.current?.dropHover(x - drag.frame.x, y - drag.frame.y)
      }
      drag.over = true
    } else if (drag.over) {
      drag.over = false
      viewerHandle.current?.dropEnd()
    }
  }
  const endListDrag = () => {
    listDrag.current = null
    setDragLabel(null)
  }
  const onElementDragEnd = (x: number, y: number) => {
    const drag = listDrag.current
    endListDrag()
    if (!drag) return
    const list = elementsDraft ?? []
    if (inFrame(drag.frame, x, y) && list.length < STUDIO_MAX_ELEMENTS) {
      // The model places it on the design with it added (its size for that place), then answers.
      const added = addElement(itemType, list, { elementCode: drag.code }, previewSize.bandWidthMm, stonesCount)
      pendingDrop.current = drag.code
      viewerHandle.current?.drop(x - drag.frame.x, y - drag.frame.y, elementPayload(added[added.length - 1]))
    } else {
      viewerHandle.current?.dropEnd()
    }
  }
  const onElementDragCancel = () => {
    endListDrag()
    viewerHandle.current?.dropEnd()
  }
  /** The model's answer to a drop: added where it landed (a fixed-place element in its place), or not at all. */
  const onDrop = (result: StudioDropResult) => {
    const code = pendingDrop.current
    pendingDrop.current = null
    if (!code || 'miss' in result) return
    setElementsDraft((current) => {
      // The tab was closed (cancelled / done) before the answer came: nothing to add it to.
      if (!current) return current
      const added = addElement(itemType, current, { elementCode: code }, previewSize.bandWidthMm, stonesCount)
      if (added === current) return current
      const slot = current.filter((element) => element.placement.onElement == null).length
      const fixed = !itemControls(itemType, 'ELEMENT', slot, previewParameters).angle
      // Placed as a drag on the model places it: the angle 0-360°, an earring's distance up to what
      // the server takes (the geometry answers -180..180° and any distance).
      const next = fixed ? added : withDraggedPlacement(added, added.length - 1, result)
      setElementIndex(next.length - 1)
      return next
    })
    setMoving(false)
  }
  /** A copy of the chosen element, a step along the piece from it (in its automatic place if it is). */
  const onDuplicateElement = () => {
    setElementsDraft((current) => {
      const list = current ?? []
      const source = list[elementIndex]
      if (!source) return list
      const step = copyStepDeg(source.sizeMm ?? 6, pieceRadiusMm(itemType, previewSize, chartDiameter, source.placement))
      const next = duplicateElement(list, elementIndex, step)
      if (next !== list) setElementIndex(next.length - 1)
      return next
    })
    setMoving(false)
  }

  /**
   * A copy of the chosen stone a step along the piece past where it is shown, chosen; on a ring in a
   * head of its own (the client's notes of 7.12, note 15), a little further for the head's prongs.
   */
  const onDuplicateStone = () => {
    setStonesDraft((current) => {
      const source = current?.[stoneIndex]
      if (!current || !source) return current
      const list = current
      const centreHead = centreHeadCode(itemType, previewParameters)
      const headed = itemType === 'RING' && Boolean(source.headCode ?? (stoneIndex === 0 ? centreHead : null))
      const size = (source.sizeMm ?? (headed || stoneIndex === 0 ? 5 : 2.5)) + (headed ? 1 : 0)
      const step = copyStepDeg(size, pieceRadiusMm(itemType, previewSize, chartDiameter, source.placement))
      const shown = shownAngleDeg(itemType, 'STONE', stoneIndex, source.placement, previewParameters)
      const next = duplicateStone(list, stoneIndex, step, centreHead, shown)
      if (next !== list) setStoneIndex(next.length - 1)
      return next
    })
    setMoving(false)
  }

  // Undo / redo (the client's design experience, images §1): every state the model shows is a
  // step; undoing sets the drafts to the one before (saved or not: leaving then asks, as for any
  // change). A state the drafts are set back to is the one already in the history: no new step.
  const snapshot = useMemo<StudioSnapshot | null>(
    () =>
      design
        ? {
            size: previewSize,
            metal: metalDraft ?? metalFromParameters(parameters),
            setting: previewSetting,
            stones: previewStones,
            elements: elementsDraft ?? elementsFromParameters(parameters),
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [design, JSON.stringify([previewSize, metalDraft, previewSetting, previewStones, elementsDraft])],
  )
  useEffect(() => {
    if (snapshot && !readOnly) setHistory((current) => recordState(current, snapshot, sameSnapshot, Date.now()))
  }, [snapshot, readOnly])
  const showSnapshot = (state: StudioSnapshot | null) => {
    if (!state) return
    setSizeDraft(state.size)
    setMetalDraft(state.metal)
    setSettingDraft(state.setting)
    setStonesDraft(state.stones)
    setElementsDraft(state.elements)
    setStoneIndex((index) => Math.max(0, Math.min(index, state.stones.length - 1)))
    setElementIndex((index) => Math.max(0, Math.min(index, state.elements.length - 1)))
    setMoving(false)
  }
  const onUndo = () => {
    const back = undoState(history)
    setHistory(back)
    showSnapshot(back.present)
  }
  const onRedo = () => {
    const forward = redoState(history)
    setHistory(forward)
    showSnapshot(forward.present)
  }
  /** Back to the start, once confirmed: no stones, elements or setting; the size and metal stay. */
  const onReset = () => {
    Alert.alert(t('studioResetTitle'), t('studioResetBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('studioResetConfirm'),
        style: 'destructive',
        onPress: () => {
          if (snapshot) showSnapshot({ ...snapshot, ...resetPiece() })
        },
      },
    ])
  }
  /** A mirror copy of the chosen stone, on the other side of the piece (the client's images §1). */
  const onMirrorStone = () => {
    setStonesDraft((current) => {
      const source = current?.[stoneIndex]
      if (!current || !source) return current
      const shown = shownAngleDeg(itemType, 'STONE', stoneIndex, source.placement, previewParameters)
      const next = mirrorStone(current, stoneIndex, centreHeadCode(itemType, previewParameters), shown)
      if (next === current) Alert.alert(t('studioMirror'), t(next.length >= STUDIO_MAX_STONES ? 'studioMirrorFull' : 'studioMirrorOnAxis'))
      else setStoneIndex(next.length - 1)
      return next
    })
    setMoving(false)
  }

  const editTarget =
    moving && tab === 'stone' && stonesDraft?.[stoneIndex]
      ? { kind: 'stone' as const, index: stoneIndex }
      : moving && headStone
        ? { kind: 'stone' as const, index: 0 }
      : // An element put on another one moves with it: a drag does not take it out of it.
        moving && tab === 'elements' && elementsDraft?.[elementIndex] && elementsDraft[elementIndex].placement.onElement == null
        ? { kind: 'element' as const, index: elementIndex }
        : null

  const persist = async (next: Record<string, unknown>, extra?: { jewelerNotes?: string }) => {
    if (!design) return null
    setBusy(true)
    try {
      const updated = await updateDesign(design.id, {
        version: design.version,
        parameters: next,
        ...extra,
      })
      await refresh()
      return updated
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed'))
      return null
    } finally {
      setBusy(false)
    }
  }

  // A generation the studio stopped waiting for on an earlier visit is attached once it is done
  // (only while the design can still be edited). The latest values are read through a ref so the
  // check runs once per design, not on every render.
  const latestForAi = useRef({ persist, parameters, editable: Boolean(design) && !readOnly })
  latestForAi.current = { persist, parameters, editable: Boolean(design) && !readOnly }
  const loadedDesignId = design?.id
  useEffect(() => {
    if (!loadedDesignId) return
    let cancelled = false
    const attachFinished = async () => {
      const job = await takeFinishedAiJob(loadedDesignId)
      if (cancelled || !job?.outputUploadId) return
      const { persist: save, parameters: current, editable } = latestForAi.current
      // The finished picture becomes the inspiration picture (nothing to do when it already is).
      const next = editable ? withGeneratedInspiration(current, job.outputUploadId) : null
      if (!next) {
        await attachedAiJob(loadedDesignId, job.id)
        return
      }
      if (await save(next)) {
        await attachedAiJob(loadedDesignId, job.id)
      }
    }
    attachFinished().catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [loadedDesignId])

  const sizeDraftError = (draft: StudioSize): string | null => {
    if (itemType === 'RING' && !draft.sizeCode) return t('sizeNeedRingSize')
    if (itemType === 'NECKLACE' && !isNecklaceLength(draft.necklaceLengthCm)) return t('dzNeedNecklaceLength')
    if (itemType === 'BRACELET') {
      const wrist = draft.wristCircumferenceCm
      if (wrist == null || wrist < WRIST_MIN_CM || wrist > WRIST_MAX_CM) return t('sizeNeedWrist')
    }
    return null
  }

  // What differs from the saved design. A tab only opened is no change (a locked size never is).
  const changes = changedDrafts(itemType, parameters, {
    size: sizeLocked ? null : sizeDraft,
    metal: metalDraft,
    setting: settingDraft,
    stones: stonesDraft,
    elements: elementsDraft,
  })
  const notesChanged =
    noteDraft != null &&
    (noteDraft !== noteFromParameters(parameters) ||
      (jewelerNotesDraft ?? '') !== (design?.jewelerNotes ?? '') ||
      (inspirationUploadDraft || undefined) !== (inspirationUploadFromParameters(parameters) || undefined))

  /**
   * Saves every tab's changes in one update: what the model shows is what is saved (a band picked
   * in one tab and stones added in another are one design). Only what changed is checked and
   * written: a tab only opened (an older design's letters without text, a size not picked yet)
   * neither blocks the save nor is rewritten. The saved design, 'unchanged' when there was nothing
   * to save, or null when it could not be saved (the user was told why).
   */
  const saveDrafts = async (): Promise<DesignDetail | 'unchanged' | null> => {
    if (!design) return null
    if (readOnly) return 'unchanged'
    if (bandConflict && (changes.size || changes.setting || changes.stones)) {
      Alert.alert(t('authErrorTitle'), bandConflict.message)
      return null
    }
    if (overlapConflict && (changes.size || changes.setting || changes.stones)) {
      Alert.alert(t('authErrorTitle'), overlapConflict.message)
      return null
    }
    const textError = changes.elements ? missingText(elementsDraft) : null
    if (textError) {
      Alert.alert(t('authErrorTitle'), textError)
      return null
    }
    if (changes.size && sizeDraft) {
      const error = sizeDraftError(sizeDraft)
      if (error) {
        Alert.alert(t('authErrorTitle'), error)
        return null
      }
    }
    const next: Record<string, unknown> = { ...parameters }
    let extra: { jewelerNotes?: string } | undefined
    let dirty = false
    if (changes.size && sizeDraft) {
      next.size = sizePayload(itemType, sizeDraft)
      dirty = true
    }
    if (changes.metal && metalDraft) {
      next.metal = metalPayload(itemType, metalDraft, parameters.metal)
      dirty = true
    }
    if (changes.setting && settingDraft) {
      next.setting = settingPayload(settingDraft, parameters, itemType)
      dirty = true
    }
    if (changes.stones && stonesDraft) {
      next.stones = stonesDraft.map(stonePayload)
      dirty = true
    }
    if (changes.elements && elementsDraft) {
      next.elements = elementsDraft.map(elementPayload)
      dirty = true
    }
    if (notesChanged) {
      next.personalNote = previewNote
      if (previewInspiration) next.inspirationUploadId = previewInspiration
      extra = { jewelerNotes: previewJewelerNotes }
      dirty = true
    }
    if (!dirty) return 'unchanged'
    const updated = await persist(next, extra)
    if (!updated) return null
    // Saved: leaving no longer asks, even before the cleared drafts render; the phone's copy goes.
    unsavedRef.current = false
    void clearLocalDraft(design.id)
    setSavedNotice(true)
    setSizeDraft(null)
    setMetalDraft(null)
    setSettingDraft(null)
    setStonesDraft(null)
    setElementsDraft(null)
    setNoteDraft(null)
    setJewelerNotesDraft(null)
    setInspirationUploadDraft(null)
    setMoving(false)
    return updated
  }

  const flushDrafts = async (): Promise<boolean> => (await saveDrafts()) !== null

  // Changes not saved yet (a tab only opened is none): leaving asks first (back button, Android's
  // back, iOS's swipe), so a band or stones the model shows are never dropped without a word.
  const unsaved = Boolean(design) && !readOnly && (Object.values(changes).some(Boolean) || notesChanged)
  const unsavedRef = useRef(unsaved)
  unsavedRef.current = unsaved
  const busyRef = useRef(busy)
  busyRef.current = busy
  const saveDraftsRef = useRef(saveDrafts)
  saveDraftsRef.current = saveDrafts
  usePreventRemove(unsaved, ({ data }) => {
    // Saved a moment ago, before this screen rendered again: nothing left to ask about.
    if (!unsavedRef.current) {
      navigation.dispatch(data.action)
      return
    }
    // A save is running: the user stays until it ends (asking now could save the same version twice).
    if (busyRef.current) return
    Alert.alert(t('studioUnsavedTitle'), t('studioUnsavedBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('studioUnsavedDiscard'),
        style: 'destructive',
        onPress: () => {
          unsavedRef.current = false
          // Thrown away: the phone's copy goes too, so it is not offered back next time.
          if (design) void clearLocalDraft(design.id)
          navigation.dispatch(data.action)
        },
      },
      {
        text: t('studioUnsavedSave'),
        onPress: () => {
          void (async () => {
            if ((await saveDraftsRef.current()) !== null) navigation.dispatch(data.action)
          })()
        },
      },
    ])
  })

  // The unsaved changes kept on the phone (the client's images §1: "שמירה גם במקרה של סגירת
  // האפליקציה"): offered back when the design opens again on the version they were made on; then
  // kept while there are changes, cleared once saved or thrown away.
  const localChecked = useRef<string | null>(null)
  const [localReady, setLocalReady] = useState(false)
  useEffect(() => {
    if (!design || readOnly || localChecked.current === design.id) return
    localChecked.current = design.id
    void (async () => {
      const kept = await readLocalDraft(design.id)
      if (!kept || kept.version !== design.version) {
        if (kept) await clearLocalDraft(design.id)
        setLocalReady(true)
        return
      }
      Alert.alert(t('studioLocalDraftTitle'), t('studioLocalDraftBody'), [
        {
          text: t('studioLocalDraftDiscard'),
          style: 'destructive',
          onPress: () => {
            void clearLocalDraft(design.id)
            setLocalReady(true)
          },
        },
        {
          text: t('studioLocalDraftRestore'),
          onPress: () => {
            showSnapshot(kept.state as StudioSnapshot)
            setLocalReady(true)
          },
        },
      ])
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design?.id, readOnly])
  // Kept only when the piece itself changed (the copy holds the five tabs, not the notes), a moment
  // after the change stops: not on every step of a drag.
  const pieceChanged = Boolean(design) && !readOnly && Object.values(changes).some(Boolean)
  useEffect(() => {
    if (!design || !localReady || !snapshot) return
    if (!pieceChanged) {
      void clearLocalDraft(design.id)
      return
    }
    const timer = setTimeout(() => void saveLocalDraft(design.id, design.version, snapshot), 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, pieceChanged, localReady])
  useEffect(() => {
    if (!savedNotice) return
    const timer = setTimeout(() => setSavedNotice(false), 2500)
    return () => clearTimeout(timer)
  }, [savedNotice])

  const closePanel = () => {
    setMoving(false)
    if (tab === 'size') setSizeDraft(null)
    else if (tab === 'metal') setMetalDraft(null)
    else if (tab === 'setting') setSettingDraft(null)
    else if (tab === 'stone') setStonesDraft(null)
    else if (tab === 'elements') setElementsDraft(null)
    else if (tab === 'inspiration') {
      setNoteDraft(null)
      setJewelerNotesDraft(null)
      setInspirationUploadDraft(null)
    }
    setTab(null)
  }

  /** "ביטול": the open tab's changes are dropped; in the stone tab, the band's stones changed there too. */
  const cancelPanel = () => {
    if (tab === 'stone') setSettingDraft(settingAtStoneTab.current)
    if (tab === 'setting') setStonesDraft(stonesAtSettingTab.current)
    closePanel()
  }

  const selectTab = (id: StudioTabId) => {
    if (tab === id) {
      setTab(null)
      return
    }
    if (id === 'size' && sizeDraft == null) setSizeDraft(sizeFromParameters(parameters))
    if (id === 'metal' && metalDraft == null) setMetalDraft(metalFromParameters(parameters))
    setMoving(false)
    if (id === 'setting' && settingDraft == null) setSettingDraft(settingFromParameters(itemType, parameters))
    if (id === 'setting') {
      stonesAtSettingTab.current = stonesDraft
      if (stonesDraft == null) {
        setStonesDraft(stonesFromParameters(parameters))
        setStoneIndex(0)
      }
    }
    if (id === 'stone') settingAtStoneTab.current = settingDraft
    if (id === 'stone' && stonesDraft == null) {
      setStonesDraft(stonesFromParameters(parameters))
      setStoneIndex(0)
    }
    if (id === 'elements' && elementsDraft == null) {
      setElementsDraft(elementsFromParameters(parameters))
      setElementIndex(0)
    }
    if (id === 'inspiration' && noteDraft == null) {
      setNoteDraft(noteFromParameters(parameters))
      setJewelerNotesDraft(design?.jewelerNotes ?? '')
      setInspirationUploadDraft(inspirationUploadFromParameters(parameters) ?? '')
    }
    setTab(id)
  }

  /**
   * A size locked by an older studio (it offered to lock the size): the designer opens it again
   * here, so a draft can be reused in another size or band width (the client's notes of 23.11).
   */
  const onUnlockSize = async () => {
    if (!design) return
    setBusy(true)
    try {
      await unlockDesign(design.id, { fields: ['size'] })
      await refresh()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  /**
   * "סיימתי": saves the open tab together with every other tab's changes the model shows (a band
   * picked in the setting tab before the stones were added is saved with them, not dropped). After
   * the band width comes the metal: it opens next (the client's notes of 23.11).
   */
  const onFinish = async () => {
    if (panelConflict) {
      Alert.alert(t('authErrorTitle'), panelConflict.message)
      return
    }
    const fromSize = tab === 'size'
    const updated = await saveDrafts()
    if (updated === null) return
    const current = updated === 'unchanged' ? design : updated
    closePanel()
    if (fromSize && current) {
      setMetalDraft(metalFromParameters(current.parameters ?? {}))
      setTab('metal')
    }
  }

  // A design just made in the wizard opens on its first step (the band), once.
  const startedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!route.params.start || !design || readOnly || startedRef.current === design.id) return
    startedRef.current = design.id
    const first = firstTab(design.itemType?.code ?? 'RING')
    if (first === 'size') setSizeDraft(sizeFromParameters(design.parameters ?? {}))
    else setMetalDraft(metalFromParameters(design.parameters ?? {}))
    setTab(first)
  }, [design, readOnly, route.params.start])

  const onPanelHelp = () => {
    if (!tab) return
    // The size tab of a necklace or a bracelet has no ring size or shank.
    const body = tab === 'size' && itemType !== 'RING' ? 'studioHelpSizeBodyOther' : TAB_HELP[tab].body
    Alert.alert(t(TAB_HELP[tab].title), t(body))
  }

  // The pictures made for the design, when its inspiration tab opens (and again after a new one).
  const loadAiJobs = useCallback(async () => {
    if (!design?.id) return
    try {
      setAiJobs(await listAiJobs(design.id))
    } catch {
      // The history is a help, not the tab: without it the tab works as before.
    }
  }, [design?.id])
  useEffect(() => {
    if (tab === 'inspiration') void loadAiJobs()
  }, [tab, loadAiJobs])
  const onPickAiJob = (job: { outputUploadId: string | null; outputUrl?: string | null }) => {
    if (!job.outputUploadId) return
    setInspirationUploadDraft(job.outputUploadId)
    setInspirationLink(job.outputUrl ?? null)
  }
  const onReportAiJob = async (job: { id: string }, reason: string) => {
    try {
      const reported = await reportAiJob(job.id, reason)
      setAiJobs((list) => list.map((item) => (item.id === reported.id ? { ...item, ...reported } : item)))
      Alert.alert(t('studioAiReportTitle'), t('studioAiReportThanks'))
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioAiReportFailed'))
    }
  }

  /**
   * Before an AI picture (the client's images §3, QA 09.12, 09.13, 09.16): how many are left, that
   * the picture only illustrates (the final spec is the jeweler's), and what goes to the provider;
   * made only once confirmed. None left: said, with the plans, and none made.
   */
  const askingQuota = useRef(false)
  const onGenerateInspiration = async () => {
    if (!design) return
    const note = previewNote.trim()
    // The AI works from the note, and from the inspiration picture when there is one: one of them
    // is needed.
    if (!previewInspiration && note.length < 3) {
      Alert.alert(t('studioInspirationGenerate'), t('studioInspirationNeedInput'))
      return
    }
    // A second tap while the balance is asked for opens no second dialog.
    if (askingQuota.current) return
    askingQuota.current = true
    let remaining: number | null | undefined
    try {
      remaining = (await getAiQuota()).remaining
    } catch {
      remaining = undefined
    } finally {
      askingQuota.current = false
    }
    if (remaining === 0) {
      Alert.alert(t('studioAiNoQuotaTitle'), t('studioAiNoQuotaBody'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('studioAiNoQuotaCta'), onPress: () => tabNavigation?.navigate('Profile', { screen: 'Pricing', initial: false }) },
      ])
      return
    }
    const balance = typeof remaining === 'number' ? `${t('studioAiConfirmBalance').replace('{{n}}', String(remaining))}\n\n` : ''
    Alert.alert(t('studioAiConfirmTitle'), `${balance}${t('studioAiConfirmIllustration')}\n\n${t('studioAiConfirmProvider')}`, [
      { text: t('cancel'), style: 'cancel' },
      { text: t('studioAiConfirmCta'), onPress: () => void generateInspiration() },
    ])
  }

  const generateInspiration = async () => {
    if (!design) return
    const note = previewNote.trim()
    // The server reads the picture from the saved design. Saving closes the panel's drafts; they
    // are opened again with what was saved, so the panel stays while the picture is made.
    const panel = {
      note: previewNote,
      jewelerNotes: previewJewelerNotes,
      picture: previewInspiration ?? '',
      link: inspirationLink,
    }
    if (!(await flushDrafts())) return
    setNoteDraft(panel.note)
    setJewelerNotesDraft(panel.jewelerNotes)
    setInspirationUploadDraft(panel.picture)
    setInspirationLink(panel.link)
    const prompt = (note.length >= 3 ? note : t('studioInspirationPhotoPrompt')).slice(0, 500)
    try {
      setBusy(true)
      const queued = await createInspiration({ designId: design.id, prompt })
      // Remembered until attached: if the wait below ends first (or fails), the next visit
      // attaches the result.
      await rememberPendingAiJob(design.id, queued.id)
      const job = await waitForAiJob(queued.id)
      if (job.status === 'SUCCEEDED' && job.outputUploadId) {
        // Saved on the design as it is now: the notes saved above made a newer version than the
        // one this function started with.
        const { persist: save, parameters: current } = latestForAi.current
        const next = withGeneratedInspiration(current, job.outputUploadId)
        if (!next || (await save(next))) {
          await attachedAiJob(design.id, queued.id)
          setInspirationUploadDraft(job.outputUploadId)
          setInspirationLink(job.outputUrl ?? null)
        }
        void loadAiJobs()
        return
      }
      if (job.status === 'QUEUED' || job.status === 'RUNNING') {
        Alert.alert(t('studioInspirationGenerate'), t('studioInspirationStillRunning'))
        return
      }
      await attachedAiJob(design.id, queued.id)
      Alert.alert(t('authErrorTitle'), job.errorMessage || t('studioInspirationGenerateFailed'))
    } catch (err) {
      if (apiErrorCode(err) === 'AI_JOB_IN_PROGRESS') {
        Alert.alert(t('studioInspirationGenerate'), t('studioInspirationStillRunning'))
        return
      }
      if (apiErrorCode(err) === 'AI_NOT_CONFIGURED') {
        Alert.alert(t('studioInspirationGenerate'), t('studioInspirationUnavailable'))
        return
      }
      const quota = aiQuotaMessage(err, locale)
      if (quota) {
        if (quota.upgrade) showPaywall(quota.message)
        else Alert.alert(t('studioInspirationGenerate'), quota.message)
        return
      }
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioInspirationGenerateFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onUploadInspiration = async () => {
    try {
      const file = await pickChatPhoto()
      if (!file) return
      setBusy(true)
      const upload = await uploadChatFile(file)
      setInspirationUploadDraft(upload.id)
      setInspirationLink(upload.contentUrl ?? null)
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onUploadElement = async () => {
    if ((elementsDraft ?? []).length >= STUDIO_MAX_ELEMENTS) return
    try {
      const file = await pickChatPhoto()
      if (!file) return
      setBusy(true)
      const upload = await uploadChatFile(file)
      setElementsDraft((current) => {
        const list = current ?? []
        const next = addElement(itemType, list, { customUploadId: upload.id }, previewSize.bandWidthMm, stonesCount)
        if (next !== list) setElementIndex(next.length - 1)
        return next
      })
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onHelp = () => {
    Alert.alert(t('studioHelpTitle'), t('studioHelpBody'))
  }

  const onContinue = async () => {
    if (!design) return
    if (!(await flushDrafts())) return
    // The designer finished the design: it moves to "jewelry I finished" (the meeting of 7.12).
    // Saved already, so a mark that fails does not hold them here; they are told.
    if (design.status === 'DRAFT' && !design.finishedAt) {
      try {
        await finishDesign(design.id)
      } catch {
        Alert.alert(t('authErrorTitle'), t('studioFinishFailed'))
      }
    }
    navigation.reset({ index: 0, routes: [{ name: 'HomeMain' }] })
    tabNavigation?.navigate('MyDesigns', { screen: 'DesignDetails', params: { designId: design.id }, initial: false })
  }

  const showPaywall = (message: string) => {
    Alert.alert(t('authErrorTitle'), message, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('studioPaywallCta'),
        onPress: () => tabNavigation?.navigate('Profile', { screen: 'Pricing', initial: false }),
      },
    ])
  }

  /**
   * Try-on (PRD 5.10). The personal photo is picked and uploaded only once the feature is on and
   * the plan includes it, so a refused try-on never sends the photo. A refusal after the upload
   * (e.g. the daily limit) deletes the photo again (`withPhotoRemovedOnRefusal`).
   */
  const onTryOn = async () => {
    if (!design) return
    if (!(await flushDrafts())) return
    setBusy(true)
    let gate: ReturnType<typeof tryOnGate>
    try {
      const [flags, entitlements] = await Promise.all([
        getFeatureFlags().catch(() => null),
        getMyEntitlements(),
      ])
      gate = tryOnGate(flags, entitlements)
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioTryOnFailed'))
      return
    } finally {
      setBusy(false)
    }
    if (gate === 'coming_soon') {
      Alert.alert(t('dzTryOnComingSoonTitle'), t('dzTryOnComingSoon'))
      return
    }
    if (gate === 'paywall') {
      showPaywall(t('studioTryOnPaywall'))
      return
    }
    // First say what the photo is for: the piece is shown on the designer's own hand / ear / neck
    // (the client's notes of 24.11: a request for a photo came with no explanation), and let them
    // take it there and then or pick one (the notes of 7.12, note 4).
    const source = await new Promise<'camera' | 'gallery' | null>((resolve) =>
      Alert.alert(
        t('studioTryOnIntroTitle'),
        t(TRY_ON_INTRO[itemType]),
        [
          { text: t('cancel'), style: 'cancel', onPress: () => resolve(null) },
          { text: t('studioTryOnCamera'), onPress: () => resolve('camera') },
          { text: t('studioTryOnGallery'), onPress: () => resolve('gallery') },
        ],
        { cancelable: true, onDismiss: () => resolve(null) },
      ),
    )
    if (!source) return
    try {
      const file = source === 'camera' ? await takeTryOnPhoto() : await pickTryOnPhoto()
      if (!file) return
      setBusy(true)
      const upload = await uploadChatFile(file)
      // Next the designer places the piece on the photo (TryOnPlacement), then confirms.
      setTryOnPhoto({ uri: file.uri, uploadId: upload.id })
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioTryOnFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onConfirmTryOn = async (placement: TryOnPlacementValue, view: TryOnView) => {
    if (!design || !tryOnPhoto) return
    const photo = tryOnPhoto
    try {
      setBusy(true)
      const job = await withPhotoRemovedOnRefusal(
        photo.uploadId,
        () => createVisualizationJob({ designId: design.id, inputUploadId: photo.uploadId, placement: tryOnRequestPlacement(placement, view) }),
        deleteUpload,
      )
      setTryOnPhoto(null)
      const output = mediaUrl(job.outputUrl)
      if (job.status === 'SUCCEEDED' && output) {
        setPreviewUri(output)
        return
      }
      Alert.alert(t('authErrorTitle'), t('studioTryOnFailed'))
    } catch (err) {
      setTryOnPhoto(null)
      const refusal = jobRefusal(err)
      if (refusal === 'coming_soon') Alert.alert(t('dzTryOnComingSoonTitle'), t('dzTryOnComingSoon'))
      else if (refusal === 'paywall') showPaywall(t('studioTryOnPaywall'))
      else if (refusal === 'quota') Alert.alert(t('authErrorTitle'), t('dzTryOnQuota'))
      else Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioTryOnFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onCancelTryOn = () => {
    const photo = tryOnPhoto
    setTryOnPhoto(null)
    // The photo was only for this try-on: it does not stay on the server.
    if (photo) void deleteUpload(photo.uploadId).catch(() => undefined)
  }

  const runExport = async (exportFormat: RenderExportFormat) => {
    if (!design) return
    if (!(await flushDrafts())) return
    try {
      setBusy(true)
      const job = await waitForRenderJob(await createRenderJob({ designId: design.id, exportFormat }))
      const uri = mediaUrl(job.outputUrl)
      if (job.status !== 'SUCCEEDED' || !uri) {
        Alert.alert(t('authErrorTitle'), job.errorMessage || t('studioExportFailed'))
        return
      }
      if (exportFormat === 'PNG_HD') {
        setPreviewUri(uri)
        return
      }
      try {
        await Linking.openURL(uri)
      } catch {
        Alert.alert(t('studioExportReady'), uri)
      }
    } catch (err) {
      // HD needs the hd_export entitlement (PRD 5.8); STL is free.
      const refusal = jobRefusal(err)
      if (refusal === 'paywall') showPaywall(t('dzExportPaywall'))
      else if (refusal === 'quota') Alert.alert(t('authErrorTitle'), t('dzExportQuota'))
      else Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioExportFailed'))
    } finally {
      setBusy(false)
    }
  }

  /**
   * Share (the client's design experience, images §1): the design is saved, the server makes a
   * picture of it with the MyJewel watermark, and the phone's share sheet opens with its link.
   */
  const onShare = async () => {
    if (!design) return
    if (!(await flushDrafts())) return
    try {
      setBusy(true)
      const { url } = await shareDesign(design.id)
      const link = mediaUrl(url) ?? url
      await Share.share({ message: `${t('studioShareMessage')}\n${link}`, url: link })
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioShareFailed'))
    } finally {
      setBusy(false)
    }
  }

  const onExport = () => {
    // What each file is, in plain words (the client's notes of 24.11).
    Alert.alert(t('studioExportTitle'), t('studioExportExplain'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('studioExportStl'), onPress: () => void runExport('STL') },
      { text: t('studioExportPng'), onPress: () => void runExport('PNG_HD') },
    ])
  }

  return (
    <View ref={rootRef} testID="studio-root" collapsable={false} style={[styles.root, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <HomeHeader backdropColor="#F6F2FF" onBack={() => navigation.goBack()} />
      {design && tryOnPhoto ? (
        <TryOnPlacement
          visible
          photoUri={tryOnPhoto.uri}
          itemType={design.itemType?.code}
          loadOverlay={(view, signal) => getTryOnOverlay(design.id, design.version, view, signal)}
          busy={busy}
          onConfirm={(placement, view) => void onConfirmTryOn(placement, view)}
          onCancel={onCancelTryOn}
        />
      ) : null}

      {error && !design ? (
        <View style={styles.errorWrap}>
          <ErrorState
            title={t('commonLoadingErrorTitle')}
            message={t('commonLoadingErrorMessage')}
            retryLabel={t('commonRetry')}
            onRetry={retry}
          />
        </View>
      ) : (
        <>
          <View style={styles.stage}>
            <View ref={viewerSlotRef} testID="studio-viewer-slot" collapsable={false} style={styles.viewerSlot}>
            <StudioViewer
              ref={viewerHandle}
              itemType={itemType}
              parameters={previewParameters}
              ringChartDiameterMm={chartDiameter}
              editTarget={editTarget}
              onPlacement={onPlacement}
              grabElements={grabElements}
              onSelectElement={setElementIndex}
              grabStones={grabStones}
              onSelectStone={onSelectStone}
              onDrop={onDrop}
            />
            {savedNotice ? (
              <View style={styles.savedNotice} pointerEvents="none" accessibilityLiveRegion="polite">
                <Text style={styles.savedNoticeText}>{t('studioSavedNotice')}</Text>
              </View>
            ) : null}
            {design && !readOnly ? (
              <View style={styles.historyRow}>
                <Pressable
                  testID="studio-undo"
                  onPress={onUndo}
                  disabled={!canUndo(history) || busy}
                  hitSlop={6}
                  style={[styles.historyBtn, (!canUndo(history) || busy) && styles.historyOff]}
                  accessibilityRole="button"
                  accessibilityLabel={t('studioUndo')}
                  accessibilityState={{ disabled: !canUndo(history) || busy }}
                >
                  <Text style={styles.historyMark}>↶</Text>
                </Pressable>
                <Pressable
                  testID="studio-redo"
                  onPress={onRedo}
                  disabled={!canRedo(history) || busy}
                  hitSlop={6}
                  style={[styles.historyBtn, (!canRedo(history) || busy) && styles.historyOff]}
                  accessibilityRole="button"
                  accessibilityLabel={t('studioRedo')}
                  accessibilityState={{ disabled: !canRedo(history) || busy }}
                >
                  <Text style={styles.historyMark}>↷</Text>
                </Pressable>
                <Pressable
                  testID="studio-reset"
                  onPress={onReset}
                  disabled={busy}
                  hitSlop={6}
                  style={[styles.historyBtn, busy && styles.historyOff]}
                  accessibilityRole="button"
                  accessibilityLabel={t('studioReset')}
                >
                  <Text style={styles.historyMark}>⟲</Text>
                </Pressable>
              </View>
            ) : null}
            {!tab ? (
              <Pressable
                onPress={onHelp}
                style={styles.helpBtn}
                accessibilityRole="button"
                accessibilityLabel={t('studioHelpA11y')}
              >
                <Text style={styles.helpMark}>?</Text>
              </Pressable>
            ) : null}
            </View>
          {tab ? (
            <View style={styles.panel} pointerEvents="auto">
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>{t(TAB_TITLE[tab])}</Text>
                <Pressable
                  testID="panel-help"
                  onPress={onPanelHelp}
                  hitSlop={10}
                  style={styles.panelHelp}
                  accessibilityRole="button"
                  accessibilityLabel={t(TAB_HELP[tab].title)}
                >
                  <Text style={styles.panelHelpMark}>?</Text>
                </Pressable>
              </View>
              <ScrollView
                testID="studio-panel-scroll"
                scrollEnabled={!dragLabel}
                style={styles.panelBody}
                contentContainerStyle={styles.panelBodyContent}
                keyboardShouldPersistTaps="handled"
              >
              {tab === 'size' && sizeDraft ? (
                <StudioSizePanel
                  itemType={itemType}
                  charts={chartsQuery.data ?? []}
                  value={sizeDraft}
                  locked={sizeLocked}
                  onUnlock={() => void onUnlockSize()}
                  busy={busy}
                  onCustomInvalid={setCustomSizeInvalid}
                  onChange={setSizeDraft}
                  onMeasureGuide={() =>
                    navigation.navigate('MeasurementGuide', { category: jewelryCategory(design?.itemType?.code) })
                  }
                />
              ) : null}
              {tab === 'metal' && metalDraft ? (
                <StudioMetalPanel
                  metals={metals}
                  itemType={itemType}
                  earringStyle={previewSize.earringStyleCode}
                  value={metalDraft}
                  onChange={setMetalDraft}
                  carriesPendant={stonesCount > 0 || elementsFromParameters(previewParameters).length > 0}
                />
              ) : null}
              {tab === 'setting' && settingDraft ? (
                <StudioSettingPanel
                  settings={settingsQuery.data ?? []}
                  itemTypeCode={itemType}
                  value={settingDraft}
                  onChange={setSettingDraft}
                  offeredStones={offeredStones}
                  shankStyle={previewSize.shankStyle}
                  shownHeadCode={shownHeadCode(itemType, previewParameters)}
                />
              ) : null}
              {tab === 'setting' && settingDraft && headStone ? (
                <StudioPlacementControls
                  ring={itemType === 'RING'}
                  controls={itemControls(itemType, 'STONE', 0, previewParameters)}
                  placement={headStone.placement}
                  shownAngleDeg={shownAngleDeg(itemType, 'STONE', 0, headStone.placement, previewParameters)}
                  bandWidthMm={previewSize.bandWidthMm}
                  onChange={(placement) =>
                    setStonesDraft((current) => current?.map((stone, index) => (index === 0 ? { ...stone, placement } : stone)) ?? current)
                  }
                  moving={moving}
                  onToggleMove={() => setMoving((on) => !on)}
                />
              ) : null}
              {tab === 'stone' && stonesDraft ? (
                <StudioStonePanel
                  itemType={itemType}
                  stones={stonesDraft}
                  onChange={setStonesDraft}
                  offered={offeredStones}
                  parameters={previewParameters}
                  bandWidthMm={previewSize.bandWidthMm}
                  selected={stoneIndex}
                  onSelect={(index) => {
                    setStoneIndex(index)
                    setMoving(false)
                  }}
                  moving={moving}
                  onToggleMove={() => setMoving((on) => !on)}
                  band={itemType === 'RING' ? previewSetting.band : null}
                  bandName={bandName}
                  onBandChange={onBandChange}
                  onDuplicate={onDuplicateStone}
                  onMirror={onMirrorStone}
                  offeredHeads={offeredSettingCodes(settingsQuery.data ?? [], itemType)}
                />
              ) : null}
              {tab === 'elements' && elementsDraft ? (
                <StudioElementPanel
                  itemType={itemType}
                  elements={elementsDraft}
                  onChange={setElementsDraft}
                  onAdd={(elementCode) =>
                    setElementsDraft((current) =>
                      addElement(itemType, current ?? [], { elementCode }, previewSize.bandWidthMm, stonesCount),
                    )
                  }
                  onUpload={() => void onUploadElement()}
                  offered={offeredElements}
                  parameters={previewParameters}
                  bandWidthMm={previewSize.bandWidthMm}
                  selected={elementIndex}
                  onSelect={(index) => {
                    setElementIndex(index)
                    setMoving(false)
                  }}
                  moving={moving}
                  onToggleMove={() => setMoving((on) => !on)}
                  onDuplicate={onDuplicateElement}
                  onDragStart={onElementDragStart}
                  onDragMove={onElementDragMove}
                  onDragEnd={onElementDragEnd}
                  onDragCancel={onElementDragCancel}
                />
              ) : null}
              {tab === 'inspiration' && noteDraft != null && jewelerNotesDraft != null ? (
                <StudioInspirationPanel
                  note={previewNote}
                  jewelerNotes={previewJewelerNotes}
                  hasImage={Boolean(previewInspiration)}
                  imageUri={inspirationUri}
                  generating={busy}
                  onChangeNote={setNoteDraft}
                  onChangeJewelerNotes={setJewelerNotesDraft}
                  onUpload={() => void onUploadInspiration()}
                  onGenerate={() => void onGenerateInspiration()}
                />
              ) : null}
              {tab === 'inspiration' && noteDraft != null ? (
                <StudioAiHistory jobs={aiJobs} onPick={onPickAiJob} onReport={(job, reason) => void onReportAiJob(job, reason)} />
              ) : null}
              </ScrollView>
              {panelConflict && !sizeTypedConflict ? <Text style={styles.warning}>{panelConflict.message}</Text> : null}
              {!panelConflict && overlapNotice ? <Text style={styles.warning}>{overlapNotice}</Text> : null}
              <View style={styles.panelActions}>
                <BrandButton
                  label={t('studioFinishCta')}
                  hug
                  flex={false}
                  disabled={busy || Boolean(panelConflict)}
                  onPress={() => void onFinish()}
                />
                <BrandButton
                  label={t('cancel')}
                  variant="outline"
                  hug
                  flex={false}
                  onPress={cancelPanel}
                  disabled={busy}
                />
              </View>
            </View>
          ) : null}
          </View>

          {!tab && design ? (
            <View style={styles.exitBar}>
              {readOnly ? <Text style={styles.readOnly}>{t('dzStudioReadOnly')}</Text> : null}
              <View style={styles.exitRow}>
                <BrandButton
                  label={t('studioTryOnCta')}
                  variant="outline"
                  disabled={busy}
                  onPress={() => void onTryOn()}
                />
                <BrandButton
                  label={t('studioExportCta')}
                  variant="outline"
                  disabled={busy}
                  onPress={onExport}
                />
                <BrandButton
                  testID="studio-share"
                  label={t('studioShareCta')}
                  variant="outline"
                  disabled={busy}
                  onPress={() => void onShare()}
                />
              </View>
              <BrandButton
                label={t('studioDoneCta')}
                flex={false}
                disabled={busy}
                onPress={() => void onContinue()}
              />
            </View>
          ) : null}

          {readOnly ? null : <StudioTabBar active={tab} onSelect={selectTab} />}
        </>
      )}
      <ChatImageViewer imageUri={previewUri} onClose={() => setPreviewUri(null)} />
      {dragLabel ? (
        // The element carried from the list, just above the finger (over the model and the panel).
        <Animated.View
          testID="studio-drag-label"
          pointerEvents="none"
          style={[styles.dragLabel, { transform: dragPos.getTranslateTransform() }]}
        >
          <Text style={styles.dragLabelText} numberOfLines={1}>
            {dragLabel}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  dragLabel: {
    position: 'absolute',
    left: -70,
    top: -64,
    width: 140,
    alignItems: 'center',
    zIndex: 50,
    elevation: 50,
  },
  dragLabelText: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    backgroundColor: colors.brand,
    borderRadius: 18,
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorWrap: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  stage: {
    flex: 1,
    minHeight: 280,
    overflow: 'hidden',
    backgroundColor: '#F6F2FF',
  },
  viewerSlot: {
    flex: 1,
    minHeight: 160,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#F6F2FF',
  },
  savedNotice: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    zIndex: 4,
    backgroundColor: colors.brand,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  savedNoticeText: {
    fontFamily: 'Heebo',
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  historyRow: {
    position: 'absolute',
    left: 12,
    top: 12,
    zIndex: 3,
    flexDirection: 'row',
    gap: 8,
  },
  historyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyOff: {
    opacity: 0.35,
  },
  historyMark: {
    fontSize: 18,
    color: colors.brand,
  },
  helpBtn: {
    position: 'absolute',
    left: 18,
    bottom: 18,
    zIndex: 3,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpMark: {
    fontFamily: 'Heebo',
    fontSize: 18,
    fontWeight: '700',
    color: colors.textInverse,
    marginTop: -1,
  },
  panel: {
    width: '100%',
    flexShrink: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
    gap: 16,
    maxHeight: '42%',
  },
  panelBody: {
    flexGrow: 0,
    maxHeight: 280,
  },
  panelBodyContent: {
    gap: 12,
    paddingBottom: 4,
  },
  panelHead: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  panelTitle: {
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  panelHelp: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelHelpMark: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '700',
    color: colors.brand,
    marginTop: -1,
  },
  warning: {
    fontFamily: 'Heebo',
    fontSize: 13,
    fontWeight: '500',
    color: '#B42318',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  readOnly: {
    fontFamily: 'Heebo',
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  panelActions: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
    direction: 'ltr',
  },
  exitBar: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 10,
    backgroundColor: colors.surface,
  },
  exitRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
  },
})
