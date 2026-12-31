import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { ChevronLeft, ChevronRight, Redo2, Save, Undo2 } from 'lucide-react-native'
import { useNavigation, usePreventRemove, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GuideBubble } from '@/src/components/GuideBubble'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import {
  StudioViewer,
  type StudioDropResult,
  type StudioModelAction,
  type StudioPlacementEvent,
  type StudioViewerHandle,
} from '@/src/components/studio/StudioViewer'
import { OutlineShape } from '@/src/components/studio/OutlineShape'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { StudioAiHistory } from '@/src/components/studio/StudioAiHistory'
import { StudioBar } from '@/src/components/studio/StudioBar'
import { tileSource } from '@/src/components/studio/StudioTile'
import {
  ChainTray,
  ClaspTray,
  ElementSizeTray,
  ElementsTray,
  FinishTray,
  HeadPlaceTray,
  HeadsTray,
  MetalTray,
  PersonalElementTray,
  RenderPromptTray,
  RenderSourceTray,
  RowStoneTray,
  RowTray,
  ShapeTray,
  SizeTray,
  StoneStepTray,
  StonesTray,
  stonePicture,
  type ExistingItem,
} from '@/src/components/studio/StudioTrays'
import type { TileDrag } from '@/src/components/studio/TrayStrip'
import { TryOnPlacement } from '@/src/components/studio/TryOnPlacement'
import { useStudioRender } from '@/src/components/studio/useStudioRender'
import { ErrorState } from '@/src/components/ui/ErrorState'
import { stoneViews } from '@/src/lib/stonePhotos'
import { ChatImageViewer } from '@/src/components/chats/ChatImageViewer'
import { finishDesign, getDesign, unlockDesign, updateDesign } from '@/src/api/designs'
import { listAiJobs, reportAiJob, type AiGenerationJob } from '@/src/api/ai'
import { createVisualizationJob, getFeatureFlags, getTryOnOverlay } from '@/src/api/visualization'
import { getMyEntitlements } from '@/src/api/subscriptions'
import { CATEGORY_CODE, listElements, listMetals, listSettings, listStones, listWizardSizeCharts } from '@/src/api/masterData'
import { deleteUpload, uploadChatFile, type LocalFile } from '@/src/api/uploads'
import { canRedo, canUndo, emptyHistory, recordState, redoState, undoState, type History } from '@/src/lib/studioHistory'
import { clearLocalDraft, readLocalDraft, saveLocalDraft } from '@/src/lib/studioLocalDraft'
import { forgetLoosePhoto, rememberLoosePhoto, removeLoosePhoto } from '@/src/lib/loosePhoto'
import { mediaUrl } from '@/src/lib/media'
import { attachedAiJob, rememberPendingAiJob, takeFinishedAiJob } from '@/src/lib/pendingAiJobs'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { isDesignReadOnly } from '@/src/lib/designActions'
import { guideDone, guideReached, type GuideStep } from '@/src/lib/guide'
import { jobRefusal, tryOnGate, withPhotoRemovedOnRefusal } from '@/src/lib/tryOn'
import { tryOnRequestPlacement, type TryOnPlacementValue, type TryOnView } from '@/src/lib/tryOnPlacement'
import {
  centreHead,
  moveItem,
  placeSideHead,
  copyItem,
  deleteItem,
  dropElement,
  dropStone,
  emptyCentre,
  fillCentre,
  onEarPart,
  pieceFromParameters,
  usualDrop,
  withoutCentreHead,
  type Dropped,
  type ItemRef,
  type Outcome,
  type StudioPiece,
} from '@/src/lib/studioActions'
import { TAB_HELP, TAB_LABEL, firstStep, previousStep, studioTabs, type StudioTabId, type TrayState } from '@/src/lib/studioSteps'
import {
  AUTO_PLACEMENT,
  FALLBACK_METALS,
  WRIST_MAX_CM,
  WRIST_MIN_CM,
  addElement,
  addStone,
  addStoneAt,
  bandThicknessOf,
  bandWidthConflict,
  changedDrafts,
  elementPayload,
  grabbableElements,
  grabbableStones,
  isNecklaceLength,
  metalPayload,
  newBand,
  pieceRadiusMm,
  ringDiameterMm,
  rowMostStones,
  settingPayload,
  settingSetsBand,
  sizePayload,
  stableJson,
  stonePayload,
  stonesOverlapping,
  viewerParameters,
  withGeneratedInspiration,
  withStoneCode,
  type StudioBand,
  type StudioElement,
  type StudioItemType,
} from '@/src/lib/studioParams'
import { BEADED_CHAINS, ringSizeDiameterMm, chainAdvice, claspsFor, elementDef, settingDef, stoneDef } from '@/src/lib/jewelryCatalog.generated'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useAppSelector } from '@/src/store/hooks'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'
import type { DesignerTabParamList, HomeStackParamList } from '@/src/navigation/types'
import type { DesignDetail, SettingItem } from '@/src/types/api'

type Nav = NativeStackNavigationProp<HomeStackParamList, 'DesignStudio'>
type TabNav = BottomTabNavigationProp<DesignerTabParamList>
type Route = RouteProp<HomeStackParamList, 'DesignStudio'>

/** How often (ms) at most the model is told where something carried over it would go. */
const DROP_HOVER_MS = 50
/** How long (ms) a word over the model stays. */
const NOTICE_MS = 3500

/** The tour's step each button belongs to (a basic ring). */
const TAB_GUIDE: Partial<Record<StudioTabId, GuideStep>> = {
  shape: 'studioShape',
  size: 'studioSize',
  metal: 'studioMetal',
  heads: 'studioHead',
  stones: 'studioStone',
}

function itemTypeCode(code: string | undefined): StudioItemType {
  if (code === 'NECKLACE' || code === 'BRACELET' || code === 'EARRINGS' || code === 'RING') return code
  return CATEGORY_CODE.ring
}

const samePiece = (a: StudioPiece, b: StudioPiece) => stableJson(a) === stableJson(b)

/** The settings the server offers for a kind of piece (an admin can turn one off). */
function offeredSettings(settings: SettingItem[], itemType: StudioItemType): string[] {
  return settings.filter((s) => !s.itemTypes?.length || s.itemTypes.some((link) => link.itemType?.code === itemType || link.itemTypeId === itemType)).map((s) => s.code)
}

/** What a finger carries from a tray to the model. */
type Carried =
  | { kind: 'stone'; stoneCode: string; headCode?: string }
  | { kind: 'element'; elementCode?: string; outline?: number[][][] }

/**
 * The studio (the client's notes and drawings of 17.12): the piece built from its parameters, at
 * most ten buttons under it, the last one "✓". A button opens its tray of pictures; every choice
 * shows on the model at once, and stones, settings and elements are put on it by the finger only.
 * What the piece cannot take is not done, and said. A completed design opens to look at only.
 */
export function DesignStudioScreen() {
  const { t, locale } = useTranslation()
  const navigation = useNavigation<Nav>()
  const tabNavigation = navigation.getParent<TabNav>()
  const route = useRoute<Route>()
  const insets = useSafeAreaInsets()
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const [tray, setTray] = useState<TrayState | null>(null)
  /** What the designer changed and has not saved yet; null: nothing. */
  const [draft, setDraft] = useState<StudioPiece | null>(null)
  /** The stone or element chosen on the model, or the ring's row of small stones. */
  const [selected, setSelected] = useState<ItemRef | null>(null)
  const selectedNow = useRef<ItemRef | null>(null)
  const choose = (item: ItemRef | null) => {
    selectedNow.current = item
    setSelected(item)
  }
  const [rowChosen, setRowChosen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [previewUri, setPreviewUri] = useState<string | null>(null)
  /** The photo being placed by hand for a try-on (uploaded; removed again if the designer cancels). */
  const [tryOnPhoto, setTryOnPhoto] = useState<{ uri: string; uploadId: string } | null>(null)
  /** A word over the model: saved, or why something was not done. */
  const [notice, setNotice] = useState<{ text: string; refused: boolean } | null>(null)
  const [aiJobs, setAiJobs] = useState<AiGenerationJob[]>([])
  const [personal, setPersonal] = useState<number[][][][]>([])
  const [personalPrompt, setPersonalPrompt] = useState('')
  const [history, setHistory] = useState<History<StudioPiece>>(emptyHistory)

  const load = useCallback((signal: AbortSignal) => getDesign(route.params.designId, signal), [route.params.designId])
  const { data: design, error, retry, refresh } = useAsyncData(load, { deps: [accessToken, route.params.designId] })
  const metalsQuery = useAsyncData((signal) => listMetals(signal), { deps: [] })
  const settingsQuery = useAsyncData((signal) => listSettings(signal), { deps: [] })
  const stonesQuery = useAsyncData((signal) => listStones(signal), { deps: [] })
  const elementsQuery = useAsyncData((signal) => listElements(signal), { deps: [] })
  const chartsQuery = useAsyncData((signal) => listWizardSizeCharts(itemTypeCode(design?.itemType?.code), signal), {
    deps: [design?.itemType?.code],
    immediate: Boolean(design?.itemType?.code),
  })

  const parameters = useMemo(() => design?.parameters ?? {}, [design?.parameters])
  const itemType = itemTypeCode(design?.itemType?.code)
  const readOnly = design ? isDesignReadOnly(design) : false
  const sizeLocked = Boolean(design?.lockedFields?.includes('size'))
  const savedPiece = useMemo(() => pieceFromParameters(itemType, parameters), [itemType, parameters])
  const piece = draft ?? savedPiece
  /** The piece as it is this very moment: what the model and the AI answer with comes between renders. */
  const current = useRef(piece)
  current.current = piece
  const draftNow = useRef(draft)
  draftNow.current = draft
  const change = (next: StudioPiece) => {
    current.current = next
    draftNow.current = next
    setDraft(next)
  }
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const settings = settingsQuery.data ?? []
  // What the server offers; empty while loading = the whole catalogue.
  const offeredHeads = offeredSettings(settings, itemType)
  const offeredStones = (stonesQuery.data ?? []).map((stone) => stone.code)
  const offeredElements = (elementsQuery.data ?? []).map((element) => element.code)
  const metals = (metalsQuery.data ?? []).length > 0 ? (metalsQuery.data ?? []) : FALLBACK_METALS
  const named = (item: { labelHe: string; labelEn: string } | null | undefined) => (item ? (locale === 'en' ? item.labelEn : item.labelHe) : '')

  const previewParameters = useMemo(() => viewerParameters(itemType, parameters, draft ?? {}), [itemType, parameters, draft])
  const chartDiameter = ringDiameterMm(chartsQuery.data ?? [], piece.size)
  const radiusMm = pieceRadiusMm(itemType, piece.size, chartDiameter, AUTO_PLACEMENT)

  // ---------------------------------------------------------------------------------------------
  // Changing the piece: only to one that can be made
  // ---------------------------------------------------------------------------------------------

  /** Why a piece cannot be made (the jewelers' rules), or null. */
  const outerRadiusOf = (next: StudioPiece) => {
    const { size, setting } = next
    const chart = ringDiameterMm(chartsQuery.data ?? [], size)
    return ringSizeDiameterMm(size.standard, size.sizeCode, chart) / 2 + bandThicknessOf(size, setting.band)
  }

  const conflictOf = (next: StudioPiece): string | null => {
    const asShown = viewerParameters(itemType, parameters, next)
    const narrow = bandWidthConflict(itemType, next.size.bandWidthMm, next.setting, settings, locale === 'en' ? 'en' : 'he', next.stones)
    if (narrow) return narrow.message
    const row = next.setting.band
    if (itemType === 'RING' && row?.count != null && row.count > rowMostStones(row, outerRadiusOf(next))) {
      return t('trayNoRoom')
    }
    if (itemType === 'RING' && next.size.shankStyle === 'SPLIT' && settingSetsBand(next.setting, parameters, itemType)) return t('studioSplitShankNoBand')
    const radius = pieceRadiusMm(itemType, next.size, ringDiameterMm(chartsQuery.data ?? [], next.size), AUTO_PLACEMENT)
    if (stonesOverlapping(itemType, next.stones, asShown, radius)) return t('studioStoneDoesNotFit')
    if (onEarPart(itemType, next, asShown)) return t('trayEarPart')
    return null
  }

  const refuse = (text: string) => setNotice({ text, refused: true })

  /**
   * Makes the piece `next`, or, when it cannot be made, leaves it as it was and says why (the
   * client's notes of 17.12: one step back). A design saved with such a fault can still be changed.
   */
  const apply = (next: StudioPiece): boolean => {
    if (readOnly) return false
    const now = current.current
    if (sizeLocked && stableJson(next.size) !== stableJson(now.size)) {
      askUnlockSize()
      return false
    }
    const conflict = conflictOf(next)
    if (conflict && conflict !== conflictOf(now)) {
      refuse(conflict)
      return false
    }
    change(next)
    return true
  }

  /** What a finger did on the model: the piece after it and what is chosen then; whether it was done. */
  const take = (outcome: Outcome): boolean => {
    if ('refused' in outcome) {
      refuse(t(outcome.refused))
      return false
    }
    if (!apply(outcome.piece)) return false
    choose(outcome.selected)
    setRowChosen(false)
    return true
  }

  const onPlacement = (event: StudioPlacementEvent) => {
    const piece = current.current
    apply(moveItem(itemType, piece, event, previewParameters, radiusMm))
  }

  const onModelAction = ({ action, kind, index }: StudioModelAction) => {
    // A second tap before the model has heard of the first: that item is no longer the chosen one.
    const chosen = selectedNow.current
    if (readOnly || !chosen || chosen.kind !== kind || chosen.index !== index) return
    const item = { kind, index }
    const piece = current.current
    take(action === 'delete' ? deleteItem(itemType, piece, item) : copyItem(itemType, piece, item, previewParameters, radiusMm))
  }

  const onSelect = (item: ItemRef | null) => {
    choose(item)
    if (item) setRowChosen(false)
    // The open tray goes on with what was touched: a stone's steps, an element's size.
    if (item?.kind === 'stone' && !emptyCentre(current.current) && tray?.tab === 'stones' && tray.step === 'list') setTray({ tab: 'stones', step: 'color' })
    if (item?.kind === 'element' && tray?.tab === 'elements') setTray({ tab: 'elements', step: 'size' })
  }

  const grabElements = useMemo(
    () => (readOnly || !design ? null : grabbableElements(itemType, piece.elements, previewParameters)),
    [readOnly, design, itemType, piece.elements, previewParameters],
  )
  const grabStones = useMemo(
    () => (readOnly || !design ? null : emptyCentre(piece) ? [0] : grabbableStones(itemType, piece.stones, previewParameters)),
    [readOnly, design, itemType, piece, previewParameters],
  )
  // Undoing may take the chosen item away.
  const shownSelected = selected && (selected.kind === 'stone' ? piece.stones : piece.elements)[selected.index] ? selected : null
  const chosenStone = shownSelected?.kind === 'stone' ? piece.stones[shownSelected.index] : null
  const chosenElement = shownSelected?.kind === 'element' ? piece.elements[shownSelected.index] : null
  const vacant = emptyCentre(piece) && selected?.kind === 'stone' && selected.index === 0
  const seat = vacant ? (piece.setting.placement ?? AUTO_PLACEMENT) : (chosenStone ?? chosenElement)?.placement
  const inlineLabel = itemType === 'BRACELET' ? t('studioInlineBracelet') : t('studioInline')
  const adjustSeat = (placement: typeof AUTO_PLACEMENT) => {
    if (vacant) {
      apply({ ...piece, setting: { ...piece.setting, placement } })
      return
    }
    if (!shownSelected || !seat) return
    const { kind, index } = shownSelected
    const replace = <T,>(item: T, i: number) => i === index ? { ...item, placement } : item
    apply(kind === 'stone' ? { ...piece, stones: piece.stones.map(replace) } : { ...piece, elements: piece.elements.map(replace) })
  }
  const band = itemType === 'RING' ? piece.setting.band : null
  const availableClasps = itemType === 'EARRINGS' ? claspsFor(itemType, piece.size.earringStyleCode) : []
  const claspPicture = availableClasps.length
    ? 'clasp_' + (availableClasps.find(code => code === piece.metal.claspCode) ?? availableClasps[0]).toLowerCase()
    : undefined

  // ---------------------------------------------------------------------------------------------
  // Carrying a tile from a tray onto the model
  // ---------------------------------------------------------------------------------------------

  const viewerHandle = useRef<StudioViewerHandle>(null)
  const rootRef = useRef<View>(null)
  const viewerSlotRef = useRef<View>(null)
  type Frame = { x: number; y: number; width: number; height: number }
  const drag = useRef<{ what: Carried; root: Frame | null; frame: Frame | null; over: boolean; hoverAt: number } | null>(null)
  const pendingDrop = useRef<Carried | null>(null)
  const [carried, setCarried] = useState<Carried | null>(null)
  const dragPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current
  const inFrame = (frame: Frame | null, x: number, y: number): frame is Frame =>
    frame != null && x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height

  /** The carried thing as it would be saved, for the model to place it at its own size. */
  const carriedPayload = (what: Carried): Record<string, unknown> => {
    if (what.kind === 'element') {
      const added = addElement(itemType, piece.elements, what, piece.size.bandWidthMm, piece.stones.length)
      return elementPayload(added[added.length - 1] ?? ({ sizeMm: null, placement: AUTO_PLACEMENT } as StudioElement))
    }
    // At the size it will have there, so it lands under the finger.
    const list = piece.stones
    const added = addStoneAt(itemType, list, what, AUTO_PLACEMENT)
    return stonePayload(added[added.length - 1] ?? addStone(itemType, [], what.stoneCode)[0])
  }

  const dragOf = (what: Carried): TileDrag => ({
    onStart: () => {
      const now = { what, root: null as Frame | null, frame: null as Frame | null, over: false, hoverAt: 0 }
      drag.current = now
      rootRef.current?.measureInWindow((x, y, width, height) => {
        now.root = { x, y, width, height }
      })
      viewerSlotRef.current?.measureInWindow((x, y, width, height) => {
        now.frame = { x, y, width, height }
      })
      setCarried(what)
    },
    onMove: (x, y) => {
      const now = drag.current
      if (!now) return
      dragPos.setValue({ x: x - (now.root?.x ?? 0), y: y - (now.root?.y ?? 0) })
      if (inFrame(now.frame, x, y)) {
        const at = Date.now()
        if (!now.over || at - now.hoverAt >= DROP_HOVER_MS) {
          now.hoverAt = at
          viewerHandle.current?.dropHover(x - now.frame.x, y - now.frame.y)
        }
        now.over = true
      } else if (now.over) {
        now.over = false
        viewerHandle.current?.dropEnd()
      }
    },
    onEnd: (x, y) => {
      const now = drag.current
      drag.current = null
      setCarried(null)
      if (!now || !inFrame(now.frame, x, y)) {
        viewerHandle.current?.dropEnd()
        return
      }
      pendingDrop.current = what
      viewerHandle.current?.drop(x - now.frame.x, y - now.frame.y, what.kind, carriedPayload(what))
    },
    onCancel: () => {
      drag.current = null
      setCarried(null)
      viewerHandle.current?.dropEnd()
    },
  })

  const put = (what: Carried, drop: Dropped) => {
    const piece = current.current
    if (what.kind === 'stone') {
      const outcome = what.headCode
        ? placeSideHead(itemType, piece, { stoneCode: what.stoneCode, headCode: what.headCode }, drop, previewParameters, radiusMm)
        : dropStone(itemType, piece, what, drop)
      if (!take(outcome)) return
      setTray(what.headCode ? { tab: 'heads', step: 'list' } : { tab: 'stones', step: 'color' })
    } else {
      if (!take(dropElement(itemType, piece, what, drop))) return
      setTray({ tab: 'elements', step: 'size' })
    }
  }
  /** The model's answer to a drop: where it landed, or that it missed the piece. */
  const onDrop = (result: StudioDropResult) => {
    const what = pendingDrop.current
    pendingDrop.current = null
    if (!what) return
    if ('miss' in result) refuse(t('trayMissed'))
    else put(what, result)
  }
  /** A screen reader's "activate": put in the usual place, there is no finger to say where. */
  const putUsual = (what: Carried) => put(what, usualDrop(itemType, piece, previewParameters, radiusMm))
  const dragHint = () => setNotice({ text: t('trayDragHint'), refused: false })

  // ---------------------------------------------------------------------------------------------
  // Undo / redo, saving and leaving
  // ---------------------------------------------------------------------------------------------

  const pieceKey = stableJson(piece)
  useEffect(() => {
    if (design && !readOnly) setHistory((current) => recordState(current, piece, samePiece, Date.now()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design?.id, pieceKey, readOnly])
  const step = (next: History<StudioPiece>) => {
    setHistory(next)
    if (!next.present) return
    change(next.present)
    // What stands at that place now may be another item.
    choose(null)
    setRowChosen(false)
  }

  const sizeError = (): string | null => {
    const { size } = piece
    if (itemType === 'RING' && !size.sizeCode) return t('sizeNeedRingSize')
    if (itemType === 'NECKLACE' && !isNecklaceLength(size.necklaceLengthCm)) return t('dzNeedNecklaceLength')
    if (itemType === 'BRACELET') {
      const wrist = size.wristCircumferenceCm
      if (wrist == null || wrist < WRIST_MIN_CM || wrist > WRIST_MAX_CM) return t('sizeNeedWrist')
    }
    return null
  }

  const changes = changedDrafts(itemType, parameters, draft ?? {})
  const unsaved = Boolean(design) && !readOnly && Object.values(changes).some(Boolean)

  const persist = async (next: Record<string, unknown>): Promise<DesignDetail | null> => {
    if (!design) return null
    setBusy(true)
    try {
      const updated = await updateDesign(design.id, { version: design.version, parameters: next })
      await refresh()
      return updated
    } catch (err) {
      // Saved from elsewhere meanwhile (an AI picture attached, another phone): read again, the changes kept.
      const stale = apiErrorCode(err) === 'STALE_VERSION'
      if (stale) await refresh()
      Alert.alert(t('authErrorTitle'), stale ? t('studioStale') : parseApiError(err) || t('designSaveFailed'))
      return null
    } finally {
      setBusy(false)
    }
  }

  /**
   * Saves what the model shows. Only what changed is checked and written: an older design's letters
   * without text, or a size not picked yet, neither block the save nor are rewritten.
   */
  const save = async (): Promise<boolean> => {
    if (!design) return false
    if (!unsaved || !draft) return true
    const sent = draft
    const bare = changes.elements ? draft.elements.find((element) => elementDef(element.elementCode)?.text && !element.text) : undefined
    const problem = bare
      ? t('studioElementTextNeeded').replace('{{name}}', named(elementDef(bare.elementCode)))
      : changes.size
        ? sizeError()
        : null
    if (problem) {
      Alert.alert(t('authErrorTitle'), problem)
      return false
    }
    const next: Record<string, unknown> = { ...parameters }
    if (changes.size) next.size = sizePayload(itemType, draft.size)
    if (changes.metal) next.metal = metalPayload(itemType, draft.metal, parameters.metal)
    if (changes.setting) next.setting = settingPayload(draft.setting, parameters, itemType)
    if (changes.stones) next.stones = draft.stones.map(stonePayload)
    if (changes.elements) next.elements = draft.elements.map(elementPayload)
    if (changes.finish) next.finishCode = draft.finish
    if (!(await persist(next))) return false
    // Something changed while it was being saved stays, not saved yet.
    if (draftNow.current !== sent) return true
    // Saved: leaving no longer asks, even before this renders again; the phone's copy goes.
    unsavedRef.current = false
    draftNow.current = null
    void clearLocalDraft(design.id)
    setDraft(null)
    setNotice({ text: t('studioSavedNotice'), refused: false })
    return true
  }

  const unsavedRef = useRef(unsaved)
  unsavedRef.current = unsaved
  const busyRef = useRef(busy)
  busyRef.current = busy
  const saveRef = useRef(save)
  saveRef.current = save
  // Leaving with changes not saved asks first (the back button, Android's back, iOS's swipe).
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
            if (await saveRef.current()) navigation.dispatch(data.action)
          })()
        },
      },
    ])
  })

  // The unsaved changes kept on the phone: offered back when the design opens again on the version
  // they were made on; kept while there are changes, cleared once saved or thrown away.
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
            // A copy an older studio kept has no finish of its own: the saved one.
            change({ ...savedPiece, ...(kept.state as Partial<StudioPiece>) })
            setLocalReady(true)
          },
        },
      ])
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design?.id, readOnly])
  useEffect(() => {
    if (!design || !localReady) return
    if (!unsaved) {
      void clearLocalDraft(design.id)
      return
    }
    const timer = setTimeout(() => void saveLocalDraft(design.id, design.version, piece), 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieceKey, unsaved, localReady, design?.version])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  /** A size locked by an older studio: the designer opens it again here. */
  const askingUnlock = useRef(false)
  const askUnlockSize = () => {
    // A slider asks at every step of the finger: one question is enough.
    if (askingUnlock.current) return
    askingUnlock.current = true
    const answered = () => {
      askingUnlock.current = false
    }
    Alert.alert(t('traySize'), t('studioSizeLocked'), [
      { text: t('cancel'), style: 'cancel', onPress: answered },
      {
        text: t('studioUnlockSize'),
        onPress: () => {
          answered()
          if (!design) return
          setBusy(true)
          unlockDesign(design.id, { fields: ['size'] })
            .then(() => refresh())
            .catch((err) => Alert.alert(t('authErrorTitle'), parseApiError(err) || t('designSaveFailed')))
            .finally(() => setBusy(false))
        },
      },
    ], { cancelable: true, onDismiss: answered })
  }

  // ---------------------------------------------------------------------------------------------
  // The bar and its trays
  // ---------------------------------------------------------------------------------------------

  const tab = tray?.tab ?? null
  /** The tour goes on once the tray of its step was used and left. */
  const leaveTray = () => {
    const done = tab ? TAB_GUIDE[tab] : undefined
    if (done) guideDone(done)
  }
  const selectTab = (id: StudioTabId) => {
    leaveTray()
    // The tour follows the designer to the button they open.
    const here = TAB_GUIDE[id]
    if (here) guideReached(here)
    setTray(tab === id ? null : id === 'elements' && chosenElement ? { tab: 'elements', step: 'size' } : firstStep(id))
  }

  // A design just made in the wizard opens on its first button, once.
  const startedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!route.params.start || !design || readOnly || startedRef.current === design.id) return
    startedRef.current = design.id
    setTray(firstStep(require('react-native').Settings.get('MJScene') || 'stones'))
  }, [design, readOnly, route.params.start])

  const openDetails = () => {
    if (!design) return
    navigation.reset({ index: 0, routes: [{ name: 'HomeMain' }] })
    tabNavigation?.navigate('MyDesigns', { screen: 'DesignDetails', params: { designId: design.id }, initial: false })
  }

  /** "✓": closes the open tray and saves; with none open, the design is done and its details open. */
  const onConfirm = async () => {
    if (!design || busy) return
    if (tray) {
      leaveTray()
      if (await save()) setTray(null)
      return
    }
    if (!(await save()) || draftNow.current) return
    guideDone('studioDone')
    // Saved already, so a mark that fails does not hold the designer here; they are told.
    if (design.status === 'DRAFT' && !design.finishedAt) {
      try {
        await finishDesign(design.id)
      } catch {
        Alert.alert(t('authErrorTitle'), t('studioFinishFailed'))
      }
    }
    openDetails()
  }

  const setBand = (next: StudioBand | null) => apply({ ...piece, setting: { ...piece.setting, band: next } })
  const chooseRow = (trayAfter: TrayState) => {
    choose(null)
    setRowChosen(true)
    setTray(trayAfter)
  }
  const headPicture = (code: string) => tileSource(`head_${code.toLowerCase()}`)
  const centreCode = piece.setting.headCode === 'NONE' ? '' : piece.setting.headCode || (piece.stones.length ? (itemType === 'RING' ? 'BASKET' : 'BEZEL') : '')
  const rowItem = (id: string, after: TrayState): ExistingItem[] =>
    band
      ? [
          {
            id,
            label: `${t('trayRow')} · ${named(settingDef(band.settingCode))}`,
            picture: tileSource(`row_${band.settingCode.toLowerCase()}`),
            settingCode: band.settingCode,
            selected: rowChosen,
            onSelect: () => chooseRow(after),
            onRemove: () => {
              setRowChosen(false)
              setBand(null)
            },
          },
        ]
      : []
  const existingHeads: ExistingItem[] = [
    ...(centreCode
      ? [
          {
            id: 'has-centre',
            label: `${t('trayCentre')} · ${named(settingDef(centreCode))}`,
            picture: headPicture(centreCode),
            settingCode: centreCode,
            selected: shownSelected?.kind === 'stone' && shownSelected.index === 0,
            onSelect: () => onSelect({ kind: 'stone', index: 0 }),
            onRemove: () => void take(withoutCentreHead(itemType, piece)),
          },
        ]
      : []),
    ...piece.stones.flatMap((stone, index) =>
      stone.headCode && stone.headCode !== 'NONE' && !(index === 0 && centreCode)
        ? [
            {
              id: `has-head-${index}`,
              label: named(settingDef(stone.headCode)),
              picture: headPicture(stone.headCode),
              settingCode: stone.headCode,
              selected: shownSelected?.kind === 'stone' && shownSelected.index === index,
              onSelect: () => onSelect({ kind: 'stone' as const, index }),
              onRemove: () => void take(deleteItem(itemType, piece, { kind: 'stone', index })),
            },
          ]
        : [],
    ),
    ...rowItem('has-row', { tab: 'heads', step: 'row' }),
  ]
  const existingStones: ExistingItem[] = [
    ...piece.stones.map((stone, index) => ({
      id: `has-stone-${index}`,
      label: locale === 'en' ? (stoneDef(stone.stoneCode)?.nameEn ?? '') : (stoneDef(stone.stoneCode)?.nameHe ?? ''),
      picture: stonePicture(stone.stoneCode),
      selected: shownSelected?.kind === 'stone' && shownSelected.index === index,
      onSelect: () => onSelect({ kind: 'stone' as const, index }),
      onRemove: () => void take(deleteItem(itemType, piece, { kind: 'stone', index })),
    })),
    ...rowItem('has-row-stones', { tab: 'stones', step: 'color' }),
  ]

  /** A stone tapped in the tray: the chosen stone's kind, the empty centre's stone; else it is carried. */
  const onPickStone = (stoneCode: string) => {
    if (rowChosen && band) {
      if (setBand({ ...band, stoneCode, colorCode: stoneDef(stoneCode)?.defaultColor ?? band.colorCode })) setTray({ tab: 'stones', step: 'color' })
      return
    }
    if (chosenStone && shownSelected) {
      const { index } = shownSelected
      if (apply({ ...piece, stones: piece.stones.map((s, i) => (i === index ? withStoneCode(s, stoneCode) : s)) })) setTray({ tab: 'stones', step: 'color' })
      return
    }
    if (emptyCentre(piece)) {
      if (take(fillCentre(itemType, piece, stoneCode))) setTray({ tab: 'stones', step: 'color' })
      return
    }
    setTray({ tab: 'stones', step: 'list', previewCode: stoneCode })
    dragHint()
  }

  const onHelp = () => {
    if (tab) Alert.alert(t(TAB_LABEL[tab]), t(TAB_HELP[tab]))
    else Alert.alert(t('studioHelpTitle'), t('studioHelpBody'))
  }

  // ---------------------------------------------------------------------------------------------
  // Renders (the "render" tray)
  // ---------------------------------------------------------------------------------------------

  const openPlans = () => tabNavigation?.navigate('Profile', { screen: 'Pricing', initial: false })
  const showPaywall = () => {
    if (!canSellSubscriptions()) return Alert.alert(t('authErrorTitle'), t('featureUnavailable'))
    Alert.alert(t('authErrorTitle'), t('studioTryOnPaywall'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('studioPaywallCta'), onPress: openPlans },
    ])
  }

  // The latest values, for work that ends after this render.
  const latest = useRef({ persist, parameters, editable: false })
  latest.current = { persist, parameters, editable: Boolean(design) && !readOnly }

  const designId = design?.id
  const loadAiJobs = useCallback(async () => {
    if (!designId) return
    try {
      setAiJobs(await listAiJobs(designId))
    } catch {
      // The history is a help: without it the tray works as before.
    }
  }, [designId])
  useEffect(() => {
    if (tab === 'render') void loadAiJobs()
  }, [tab, loadAiJobs])

  /** A picture as the design's inspiration picture, which a jeweler sees too; on the design as it is now. */
  const keepPicture = async (uploadId: string): Promise<boolean> => {
    const next = latest.current.editable ? withGeneratedInspiration(latest.current.parameters, uploadId) : null
    return !next || (await latest.current.persist(next)) !== null
  }
  /** Keeps a finished picture as the design's inspiration picture, on the design as it is now. */
  const attachPicture = async (job: AiGenerationJob) => {
    // Left meanwhile: the next visit attaches it, on the design as it is then.
    if (!designId || !job.outputUploadId || !mounted.current) return
    if (await keepPicture(job.outputUploadId)) await attachedAiJob(designId, job.id)
  }
  /** What the studio stopped waiting for on an earlier visit, once it is done: paid for, so not lost. */
  const receive = async (job: AiGenerationJob) => {
    if (!designId) return
    if (job.kind === 'ELEMENT') {
      if (job.result?.outline) onOutline(job.result.outline)
    } else if (job.kind === 'EDIT') {
      const proposed = job.result?.parameters
      if (proposed) {
        Alert.alert(t('renderEditTitle'), t('renderEditReady'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('renderEditCta'), onPress: () => onParameters(proposed) },
        ])
      }
    } else if (job.kind !== 'WORN') {
      await attachPicture(job)
      return
    }
    await attachedAiJob(designId, job.id)
  }
  useEffect(() => {
    if (!designId || readOnly) return
    let cancelled = false
    void removeLoosePhoto()
    void takeFinishedAiJob(designId)
      .then((job) => (job && !cancelled ? receive(job) : undefined))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [designId, readOnly])

  /**
   * Try-on by hand (PRD 5.10): the photo is uploaded only once the feature is on and the plan
   * includes it; a refusal after that deletes it again.
   */
  const placeByHand = async (photo: LocalFile) => {
    if (!design || !(await save())) return
    setBusy(true)
    try {
      const [flags, entitlements] = await Promise.all([getFeatureFlags().catch(() => null), getMyEntitlements()])
      const gate = tryOnGate(flags, entitlements)
      if (gate === 'coming_soon') Alert.alert(t('dzTryOnComingSoonTitle'), t('dzTryOnComingSoon'))
      else if (gate === 'paywall') showPaywall()
      else {
        const { id } = await uploadChatFile(photo)
        await rememberLoosePhoto(id)
        // Left while it was sent: nothing will use it.
        if (!mounted.current) void removeLoosePhoto()
        else setTryOnPhoto({ uri: photo.uri, uploadId: id })
      }
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || t('studioTryOnFailed'))
    } finally {
      setBusy(false)
    }
  }
  const onConfirmTryOn = async (placement: TryOnPlacementValue, view: TryOnView) => {
    if (!design || !tryOnPhoto) return
    const photo = tryOnPhoto
    setBusy(true)
    try {
      const job = await withPhotoRemovedOnRefusal(
        photo.uploadId,
        () => createVisualizationJob({ designId: design.id, inputUploadId: photo.uploadId, placement: tryOnRequestPlacement(placement, view) }),
        deleteUpload,
      )
      await forgetLoosePhoto()
      setTryOnPhoto(null)
      const output = mediaUrl(job.outputUrl)
      if (job.status === 'SUCCEEDED' && output) setPreviewUri(output)
      else Alert.alert(t('authErrorTitle'), t('studioTryOnFailed'))
    } catch (err) {
      setTryOnPhoto(null)
      const refusal = jobRefusal(err)
      if (refusal === 'coming_soon') Alert.alert(t('dzTryOnComingSoonTitle'), t('dzTryOnComingSoon'))
      else if (refusal === 'paywall') showPaywall()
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
    if (photo) void removeLoosePhoto()
  }
  // The screen left with the photo still being placed: it goes too.
  useEffect(
    () => () => {
      void removeLoosePhoto()
    },
    [],
  )

  const onParameters = (proposed: Record<string, unknown>) => {
    const built = pieceFromParameters(itemType, { ...latest.current.parameters, ...proposed })
    const offered = metalsQuery.data?.find((m) => m.code === built.metal.metalCode)
    if (metalsQuery.data?.length && !offered?.purities.some((p) => p.code === built.metal.purityCode)) {
      refuse(t('renderEditMetalUnavailable'))
      return
    }
    // Keep a locked size and enforce the same fabrication rules as manual edits.
    if (!apply(sizeLocked ? { ...built, size: current.current.size } : built)) return
    drag.current = null
    setCarried(null)
    choose(null)
    setRowChosen(false)
    setTray(null)
    setNotice({ text: t('renderEditDone'), refused: false })
  }
  const onOutline = (outline: number[][][]) => {
    setPersonal((list) => [outline, ...list])
    setPersonalPrompt('')
    setTray({ tab: 'elements', step: 'list' })
    dragHint()
  }

  const render = useStudioRender({
    designId,
    itemType,
    save,
    onPicture: async (job) => {
      await attachPicture(job)
      void loadAiJobs()
    },
    onChosen: keepPicture,
    onParameters,
    onOutline,
    onPlaceByHand: (photo) => void placeByHand(photo),
    onShow: setPreviewUri,
    onPlans: openPlans,
    remember: (jobId) => (designId ? rememberPendingAiJob(designId, jobId) : Promise.resolve()),
    received: (jobId) => (designId ? attachedAiJob(designId, jobId) : Promise.resolve()),
    here: () => mounted.current,
  })
  const takePhoto = async (camera: boolean) => {
    if (await render.take(camera)) setTray({ tab: 'render', step: 'prompt' })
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

  const back = tray ? previousStep(tray, rowChosen && !!band) : null
  // A tap before placement previews the stone without creating, moving or saving it.
  const bead = piece.metal.chain?.bead
  const previewStoneCode = tray?.tab === 'stones'
    ? (rowChosen ? band?.stoneCode : chosenStone?.stoneCode) ?? tray.previewCode
    : tray?.tab === 'chain' && tray.step === 'beads' && bead?.headCode
      ? bead.stoneCode ?? 'DIAMOND'
      : undefined
  const stoneStrip = stoneViews(previewStoneCode)
  const outerRadiusMm = outerRadiusOf(piece)

  const trayBody = () => {
    if (!tray) return null
    switch (tray.tab) {
      case 'shape':
        return <ShapeTray size={piece.size} metal={piece.metal} onSize={(size) => void apply({ ...piece, size })} onMetal={(metal) => void apply({ ...piece, metal })} />
      case 'size':
        return <SizeTray itemType={itemType} size={piece.size} band={band} metal={piece.metal} onSize={(size) => void apply({ ...piece, size })} onMetal={(metal) => void apply({ ...piece, metal })} />
      case 'metal':
        return <MetalTray metals={metals} value={piece.metal} onChange={(metal) => void apply({ ...piece, metal })} />
      case 'finish':
        return <FinishTray value={piece.finish} metalCode={piece.metal.metalCode} onChange={(finish) => void apply({ ...piece, finish })} />
      case 'clasp':
        return <ClaspTray itemType={itemType} earringStyle={piece.size.earringStyleCode} value={piece.metal} onChange={(metal) => void apply({ ...piece, metal })} />
      case 'chain':
        return <ChainTray step={BEADED_CHAINS.includes(piece.metal.chain?.styleCode ?? '') ? tray.step : 'styles'} value={piece.metal} advice={chainAdvice(itemType, piece.metal.chain?.styleCode, piece.stones.length + piece.elements.length > 0, locale === 'en' ? 'en' : 'he')} onChange={(metal) => void apply({ ...piece, metal })} onBeads={() => setTray({ tab: 'chain', step: 'beads' })} />
      case 'heads':
        if (tray.step === 'where') {
          const what: Carried = { kind: 'stone', stoneCode: piece.stones[piece.stones.length - 1]?.stoneCode ?? 'DIAMOND', headCode: tray.headCode }
          return (
            <HeadPlaceTray
              headCode={tray.headCode}
              canRow={itemType === 'RING' && piece.size.shankStyle !== 'SPLIT'}
              onCentre={() => {
                if (take(centreHead(itemType, piece, tray.headCode))) setTray({ tab: 'heads', step: 'list' })
              }}
              sideDrag={dragOf(what)}
              onSideHint={dragHint}
              onSideAuto={() => putUsual(what)}
              onRow={(settingCode) => {
                if (setBand(band ? { ...band, settingCode } : newBand(settingCode))) chooseRow({ tab: 'heads', step: 'row' })
              }}
            />
          )
        }
        if (tray.step === 'row' && band) return <RowTray band={band} most={rowMostStones(band, outerRadiusMm)} offered={offeredHeads} onChange={(next) => void setBand(next)} />
        return <HeadsTray existing={existingHeads} offered={offeredHeads} onPick={(headCode) => setTray({ tab: 'heads', step: 'where', headCode })} />
      case 'stones':
        if (tray.step !== 'list' && rowChosen && band) {
          return <RowStoneTray step={tray.step} band={band} onChange={(next) => void setBand(next)} onNext={() => setTray({ tab: 'stones', step: 'size' })} />
        }
        if (tray.step !== 'list' && chosenStone && shownSelected) {
          const { index } = shownSelected
          return (
            <StoneStepTray
              step={tray.step}
              stone={chosenStone}
              onChange={(next) => void apply({ ...piece, stones: piece.stones.map((s, i) => (i === index ? next : s)) })}
              onNext={() => setTray({ tab: 'stones', step: tray.step === 'color' ? 'cut' : 'size' })}
            />
          )
        }
        return (
          <StonesTray
            existing={existingStones}
            offered={offeredStones}
            selected={rowChosen ? band?.stoneCode : chosenStone?.stoneCode}
            onPick={onPickStone}
            dragFor={(stoneCode) => dragOf({ kind: 'stone', stoneCode })}
            onAuto={(stoneCode) => (chosenStone || rowChosen || emptyCentre(piece) ? onPickStone(stoneCode) : putUsual({ kind: 'stone', stoneCode }))}
          />
        )
      case 'elements':
        if (tray.step === 'ai') return <PersonalElementTray value={personalPrompt} onChange={setPersonalPrompt} working={render.working} onMake={() => void render.makeElement(personalPrompt)} />
        if (tray.step === 'size' && chosenElement && shownSelected) {
          const { index } = shownSelected
          return <ElementSizeTray element={chosenElement} onChange={(next) => void apply({ ...piece, elements: piece.elements.map((e, i) => (i === index ? next : e)) })} />
        }
        return (
          <ElementsTray
            offered={offeredElements}
            dragFor={(elementCode) => dragOf({ kind: 'element', elementCode })}
            onHint={dragHint}
            onAuto={(elementCode) => putUsual({ kind: 'element', elementCode })}
            onPersonal={() => setTray({ tab: 'elements', step: 'ai' })}
            personal={personal}
            dragPersonal={(outline) => dragOf({ kind: 'element', outline })}
            onAutoPersonal={(outline) => putUsual({ kind: 'element', outline })}
          />
        )
      case 'render':
        if (tray.step === 'prompt') {
          const body = render.picture != null && 'body' in render.picture
          return (
            <RenderPromptTray
              pictureUri={render.picture?.uri ?? null}
              prompt={render.prompt}
              onPrompt={render.setPrompt}
              working={render.working || busy}
              onMake={() => void render.generate()}
              onEdit={body ? undefined : () => void render.edit()}
            />
          )
        }
        return (
          <>
            <RenderSourceTray
              onAi={() => {
                render.setPicture(null)
                setTray({ tab: 'render', step: 'prompt' })
              }}
              onCamera={() => void takePhoto(true)}
              onGallery={() => void takePhoto(false)}
            />
            <StudioAiHistory
              jobs={aiJobs}
              onPick={(job) => {
                const uri = mediaUrl(job.outputUrl)
                if (!uri || !job.outputUploadId) return
                // The designer wearing it: theirs to look at, not a picture to work from.
                if (job.kind === 'WORN') return setPreviewUri(uri)
                render.setPicture({ uri, uploadId: job.outputUploadId })
                setTray({ tab: 'render', step: 'prompt' })
              }}
              onReport={(job, reason) => void onReportAiJob(job, reason)}
            />
          </>
        )
    }
  }

  const carriedPicture = carried
    ? carried.kind === 'stone'
      ? carried.headCode
        ? headPicture(carried.headCode)
        : stonePicture(carried.stoneCode)
      : carried.elementCode
        ? tileSource(`element_${carried.elementCode.toLowerCase()}`)
        : null
    : null

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View ref={rootRef} testID="studio-root" collapsable={false} style={[styles.root, { paddingBottom: Math.max(insets.bottom, 4) }]}>
        <StudioHeader top={insets.top} onBack={() => navigation.goBack()} onHelp={onHelp} onSave={design && !readOnly ? () => void save() : undefined} canSave={unsaved && !busy && !render.working} />
        {itemType === 'RING' && design && !readOnly ? <GuideBubble steps={['studioShape', 'studioSize', 'studioMetal', 'studioHead', 'studioStone', 'studioDone']} /> : null}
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
            <ErrorState title={t('commonLoadingErrorTitle')} message={t('commonLoadingErrorMessage')} retryLabel={t('commonRetry')} onRetry={retry} />
          </View>
        ) : (
          <>
            <View ref={viewerSlotRef} testID="studio-viewer-slot" collapsable={false} style={styles.viewerSlot}>
              <StudioViewer
                ref={viewerHandle}
                itemType={itemType}
                parameters={previewParameters}
                ringChartDiameterMm={chartDiameter}
                onPlacement={onPlacement}
                grabElements={grabElements}
                grabStones={grabStones}
                onSelect={onSelect}
                selected={readOnly ? null : shownSelected}
                onAction={onModelAction}
                onDrop={onDrop}
              />
              {render.working ? (
                // Her words for a picture being made (the messages of 11.12).
                <View style={styles.notice} pointerEvents="none" accessibilityLiveRegion="polite">
                  <Text style={styles.noticeText}>{t('studioInspirationGenerating')}</Text>
                </View>
              ) : notice ? (
                <View style={[styles.notice, notice.refused && styles.noticeRefused]} pointerEvents="none" accessibilityLiveRegion="polite">
                  <Text style={styles.noticeText}>{notice.text}</Text>
                </View>
              ) : null}
              {design && !readOnly ? (
                <View style={styles.historyRow}>
                  <HistoryButton testID="studio-undo" label={t('studioUndo')} disabled={!canUndo(history) || busy} onPress={() => step(undoState(history))}>
                    <Undo2 size={19} color={colors.brand} strokeWidth={2.2} />
                  </HistoryButton>
                  <HistoryButton testID="studio-redo" label={t('studioRedo')} disabled={!canRedo(history) || busy} onPress={() => step(redoState(history))}>
                    <Redo2 size={19} color={colors.brand} strokeWidth={2.2} />
                  </HistoryButton>
                </View>
              ) : null}
            </View>

            {seat && !readOnly && !rowChosen ? (
              <View style={styles.placementRow} testID="studio-placement">
                <View style={styles.turnTrack}>
                  <StudioSlider label={t('studioTurn')} valueLabel={seat.rotationDeg + '°'} value={seat.rotationDeg}
                    min={-180} max={180} step={5} onChange={(rotationDeg) => adjustSeat({ ...seat, rotationDeg })} />
                </View>
                {(itemType === 'NECKLACE' || itemType === 'BRACELET') && seat.onElement == null ? (
                  <Pressable testID="studio-inline" accessibilityRole="switch" accessibilityLabel={inlineLabel}
                    accessibilityState={{ checked: !!seat.inline }} style={[styles.inlineButton, seat.inline && styles.inlineActive]}
                    onPress={() => adjustSeat({ ...seat, inline: seat.inline ? undefined : true, offsetMm: 0 })}>
                    <Text style={[styles.inlineText, seat.inline && styles.inlineSelected]}>{seat.inline ? inlineLabel : t(itemType === 'BRACELET' ? 'studioCharm' : 'studioPendant')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {tray ? (
              <View style={styles.tray} testID="studio-tray">
                <View style={styles.trayHead}>
                  <Text style={styles.trayTitle}>{t(TAB_LABEL[tray.tab])}</Text>
                  {stoneStrip ? (
                    <Pressable
                      testID="enlarge-stone"
                      onPress={() => setPreviewUri(Image.resolveAssetSource(stoneStrip).uri)}
                      accessibilityRole="button"
                      accessibilityLabel={t('trayStoneViews')}
                      style={styles.stonePreview}>
                      <Image testID="stone-views" source={stoneStrip} style={styles.stoneViews} resizeMode="contain" accessibilityIgnoresInvertColors />
                    </Pressable>
                  ) : null}
                  {back ? (
                    <Pressable testID="tray-back" onPress={() => setTray(back)} hitSlop={12} style={styles.trayBack} accessibilityRole="button" accessibilityLabel={t('trayBack')}>
                      <Text style={styles.trayBackText}>{t('trayBack')}</Text>
                      <ChevronRight size={18} color={colors.brand} strokeWidth={2.2} style={styles.flip} />
                    </Pressable>
                  ) : null}
                </View>
                {trayBody()}
              </View>
            ) : null}

            {readOnly ? (
              <Text style={styles.readOnly}>{t('dzStudioReadOnly')}</Text>
            ) : design ? (
              <StudioBar itemType={itemType} claspPicture={claspPicture} active={tab} onSelect={selectTab} onConfirm={() => void onConfirm()} busy={busy} />
            ) : null}
          </>
        )}
        <ChatImageViewer imageUri={previewUri} onClose={() => setPreviewUri(null)} />
        {carried ? (
          // What is carried, just above the finger (over the model and the tray).
          <Animated.View testID="studio-carried" pointerEvents="none" style={[styles.carried, { transform: dragPos.getTranslateTransform() }]}>
            {carriedPicture ? (
              <Image source={carriedPicture} style={styles.carriedPicture} resizeMode="contain" />
            ) : carried.kind === 'element' && carried.outline ? (
              <OutlineShape outline={carried.outline} size={56} />
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  )
}

/** One low row, so the model keeps the room: back, the MyJewel mark, and "?". */
function StudioHeader({ top, onBack, onHelp, onSave, canSave }: { top: number; onBack: () => void; onHelp: () => void; onSave?: () => void; canSave: boolean }) {
  const { t } = useTranslation()
  return (
    <View style={[styles.header, { paddingTop: top + 4 }]}>
      <View style={styles.headerActions}>
        <Pressable testID="studio-back" onPress={onBack} hitSlop={3} style={styles.headerSide} accessibilityRole="button" accessibilityLabel={t('jwBack')}>
          <ChevronLeft size={26} color={colors.ink} strokeWidth={1.8} />
        </Pressable>
        {onSave ? (
          <Pressable testID="studio-save" onPress={onSave} disabled={!canSave} style={styles.headerSide} accessibilityRole="button" accessibilityLabel={t('studioUnsavedSave')} accessibilityState={{ disabled: !canSave }}>
            <Save size={21} color={canSave ? colors.brand : colors.textSecondary} strokeWidth={1.8} />
          </Pressable>
        ) : null}
      </View>
      <BrandLogo size="sm" />
      <Pressable testID="studio-help" onPress={onHelp} hitSlop={6} style={[styles.headerSide, { marginLeft: 40 }]} accessibilityRole="button" accessibilityLabel={t('helpOpen')}>
        <View style={styles.help}>
          <Text style={styles.helpMark}>?</Text>
        </View>
      </Pressable>
    </View>
  )
}

function HistoryButton({ testID, label, disabled, onPress, children }: { testID: string; label: string; disabled: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[styles.historyBtn, disabled && styles.historyOff]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      {children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 4, backgroundColor: '#F6F2FF' },
  headerActions: { width: 80, flexDirection: 'row' },
  headerSide: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  help: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.brand, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  helpMark: { fontFamily: 'Heebo', fontSize: 16, fontWeight: '700', color: colors.brand },
  errorWrap: { flex: 1, padding: 24, justifyContent: 'center' },
  viewerSlot: { flex: 1, minHeight: 160, overflow: 'hidden', backgroundColor: '#F6F2FF' },
  notice: {
    position: 'absolute',
    top: 56,
    alignSelf: 'center',
    maxWidth: '78%',
    zIndex: 6,
    backgroundColor: colors.brand,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  noticeRefused: { backgroundColor: '#B42318' },
  noticeText: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '600', color: '#FFFFFF', textAlign: 'center', writingDirection: 'rtl' },
  turnTrack: { flex: 1 },
  inlineSelected: { color: 'white' },
  placementRow: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 16, gap: 12, backgroundColor: '#fff' },
  inlineButton: { borderWidth: 1, borderColor: colors.brand, minHeight: 44, maxWidth: '44%', justifyContent: 'center', borderRadius: 14, paddingHorizontal: 12 },
  inlineActive: { backgroundColor: colors.brand },
  inlineText: { color: colors.brand, fontWeight: '600', textAlign: 'center', fontSize: 13 },
  historyRow: { position: 'absolute', left: 12, top: 12, zIndex: 5, flexDirection: 'row', gap: 8 },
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
  historyOff: { opacity: 0.35 },
  tray: {
    width: '100%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  trayHead: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 },
  stonePreview: { width: 148, maxWidth: '46%', height: 52, borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  stoneViews: { width: '100%', height: '100%' },
  trayTitle: { flexShrink: 1, fontFamily: 'Heebo', fontSize: 15, fontWeight: '600', color: colors.ink, writingDirection: 'rtl' },
  trayBack: { flexDirection: 'row-reverse', alignItems: 'center', gap: 2 },
  trayBackText: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '600', color: colors.brand },
  flip: { transform: [{ scaleX: -1 }] },
  readOnly: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '500', color: colors.textSecondary, textAlign: 'center', writingDirection: 'rtl', padding: 12 },
  carried: {
    position: 'absolute',
    left: -34,
    top: -82,
    width: 68,
    height: 68,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: colors.brand,
    zIndex: 50,
    elevation: 50,
  },
  carriedPicture: { width: 58, height: 58 },
})
