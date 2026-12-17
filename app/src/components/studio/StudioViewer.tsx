import { useEffect, useImperativeHandle, useMemo, useRef, type ComponentType, type Ref } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import WebView from 'react-native-webview'
import type { WebView as WebViewRef, WebViewMessageEvent } from 'react-native-webview'
import { studioViewerHtml } from '@/src/lib/studioViewerHtml'
import { API_BASE_URL } from '@/src/lib/api'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type StudioItemType = 'RING' | 'NECKLACE' | 'BRACELET' | 'EARRINGS'

/** The item a drag on the model places. */
export type StudioEditTarget = { kind: 'stone' | 'element'; index: number }

/**
 * Where the user let go of an item on the model. `behindHead`: a stud's element let go over the
 * stone's head goes to the centre, behind it.
 */
export type StudioPlacementEvent = StudioEditTarget & { angleDeg: number; offsetMm: number; behindHead?: true }

/** A placement posted by the viewer page, or null for any other message. */
export function placementFromMessage(data: string): StudioPlacementEvent | null {
  if (!data.startsWith('placement:')) return null
  try {
    const value = JSON.parse(data.slice('placement:'.length)) as Record<string, unknown>
    const { kind, index, angleDeg, offsetMm } = value
    if ((kind !== 'stone' && kind !== 'element') || !Number.isInteger(index)) return null
    if (typeof angleDeg !== 'number' || !Number.isFinite(angleDeg) || typeof offsetMm !== 'number' || !Number.isFinite(offsetMm)) {
      return null
    }
    const event: StudioPlacementEvent = { kind, index: index as number, angleDeg, offsetMm }
    return value.behindHead === true ? { ...event, behindHead: true } : event
  } catch {
    return null
  }
}

/** An element or a stone touched on the model, posted by the page; null for any other message. */
export function selectFromMessage(data: string): StudioEditTarget | null {
  if (!data.startsWith('select:')) return null
  try {
    const value = JSON.parse(data.slice('select:'.length)) as Record<string, unknown>
    const kind = value?.kind
    const index = value?.index
    if ((kind !== 'element' && kind !== 'stone') || typeof index !== 'number' || !Number.isInteger(index) || index < 0) return null
    return { kind, index }
  } catch {
    return null
  }
}

/** "Delete" or "duplicate" pressed beside the item on the model, or null for any other message. */
export type StudioModelAction = StudioEditTarget & { action: 'delete' | 'duplicate' }
export function actionFromMessage(data: string): StudioModelAction | null {
  if (!data.startsWith('action:')) return null
  const item = selectFromMessage(`select:${data.slice('action:'.length)}`)
  if (!item) return null
  const { action } = JSON.parse(data.slice('action:'.length)) as { action?: unknown }
  return action === 'delete' || action === 'duplicate' ? { ...item, action } : null
}

/**
 * Where something dragged from a tray was let go on the piece (`on`: the stone or element already
 * there), or that it missed the piece.
 */
export type StudioDropResult = { miss: true } | { angleDeg: number; offsetMm: number; behindHead?: true; on?: StudioEditTarget }

/** A drop result posted by the page, or null for any other message. */
export function dropFromMessage(data: string): StudioDropResult | null {
  if (!data.startsWith('drop:')) return null
  try {
    const value = JSON.parse(data.slice('drop:'.length)) as Record<string, unknown>
    if (!value || typeof value !== 'object') return null
    if (value.miss === true) return { miss: true }
    const { angleDeg, offsetMm } = value
    if (typeof angleDeg !== 'number' || !Number.isFinite(angleDeg) || typeof offsetMm !== 'number' || !Number.isFinite(offsetMm)) {
      return null
    }
    const on = value.on ? selectFromMessage(`select:${JSON.stringify(value.on)}`) : null
    return { angleDeg, offsetMm, ...(value.behindHead === true ? { behindHead: true as const } : {}), ...(on ? { on } : {}) }
  } catch {
    return null
  }
}

/**
 * What the screen drives while something is dragged from a tray over the model (x, y in the
 * viewer's own points): show where it would go, drop it (the page answers through `onDrop`), or
 * stop showing it.
 */
export type StudioViewerHandle = {
  dropHover(x: number, y: number): void
  dropEnd(): void
  drop(x: number, y: number, kind: 'stone' | 'element', item: Record<string, unknown>): void
}

type StudioViewerProps = {
  itemType?: StudioItemType
  /** The design's parameters with the open tab's draft applied: what the piece looks like now. */
  parameters: Record<string, unknown>
  /** Inner diameter of the chosen ring size from the size chart (mm), when known. */
  ringChartDiameterMm?: number | null
  interactive?: boolean
  /** While set, a one-finger drag on the model moves this item (the view no longer turns). */
  editTarget?: StudioEditTarget | null
  onPlacement?: (event: StudioPlacementEvent) => void
  /**
   * The elements tab is open: a touch on an element selects it, and a drag moves the ones listed
   * here (those standing on their own, not in a fixed place). Null / left out: a touch turns the view.
   */
  grabElements?: number[] | null
  /**
   * The stone or setting tab is open (the meeting of 7.12, note 17): a touch on a stone (or its
   * head) selects it, and a drag moves the ones listed here, their heads with them. Null: off.
   */
  grabStones?: number[] | null
  /** An item touched on the model, or null: a tap beside every one. */
  onSelect?: (item: StudioEditTarget | null) => void
  /** The chosen item: "delete" and "duplicate" stand by it on the model. */
  selected?: StudioEditTarget | null
  onAction?: (event: StudioModelAction) => void
  onDrop?: (result: StudioDropResult) => void
  ref?: Ref<StudioViewerHandle>
}

type StudioWebViewProps = {
  ref?: Ref<WebViewRef | null>
  originWhitelist?: string[]
  source: { html: string; baseUrl?: string }
  style?: object
  scrollEnabled?: boolean
  bounces?: boolean
  overScrollMode?: 'never' | 'always' | 'content'
  javaScriptEnabled?: boolean
  allowsInlineMediaPlayback?: boolean
  automaticallyAdjustContentInsets?: boolean
  contentInsetAdjustmentBehavior?: 'never' | 'automatic' | 'scrollableAxes' | 'always'
  allowFileAccess?: boolean
  allowFileAccessFromFileURLs?: boolean
  allowUniversalAccessFromFileURLs?: boolean
  mixedContentMode?: 'never' | 'always' | 'compatibility'
  nestedScrollEnabled?: boolean
  directionalLockEnabled?: boolean
  onMessage?: (event: WebViewMessageEvent) => void
}

const StudioWebView = WebView as unknown as ComponentType<StudioWebViewProps>

/** The view buttons: the camera square to the piece's front, its side, or from above. */
const VIEW_BUTTONS: Array<{ view: 'front' | 'side' | 'top'; labelKey: TranslationKey }> = [
  { view: 'front', labelKey: 'studioViewFront' },
  { view: 'side', labelKey: 'studioViewSide' },
  { view: 'top', labelKey: 'studioViewTop' },
]

function send(view: WebViewRef | null, payload: Record<string, unknown>) {
  view?.injectJavaScript(`window.__studioSet && window.__studioSet(${JSON.stringify(payload)}); true;`)
}

/**
 * The 3D studio: builds the piece from its parameters with the same geometry the server exports
 * (STL, HD pictures), so edits show exactly what will be made. Tabs only PATCH parameters.
 */
export function StudioViewer({
  itemType = 'RING',
  parameters,
  ringChartDiameterMm,
  interactive = true,
  editTarget = null,
  onPlacement,
  grabElements = null,
  grabStones = null,
  onSelect,
  selected = null,
  onAction,
  onDrop,
  ref: handleRef,
}: StudioViewerProps) {
  const { t } = useTranslation()
  const ref = useRef<WebViewRef>(null)
  const ready = useRef(false)
  const design = useMemo(
    () => ({ type: 'setDesign', itemType, parameters, ringChartDiameterMm: ringChartDiameterMm ?? null }),
    [itemType, parameters, ringChartDiameterMm],
  )
  const designJson = JSON.stringify(design)
  const designRef = useRef(design)
  designRef.current = design

  const edit = useMemo(() => ({ type: 'edit', target: editTarget }), [editTarget])
  const editRef = useRef(edit)
  editRef.current = edit
  const editJson = JSON.stringify(edit)
  const onPlacementRef = useRef(onPlacement)
  onPlacementRef.current = onPlacement
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction
  const onDropRef = useRef(onDrop)
  onDropRef.current = onDrop

  const grab = useMemo(() => ({ type: 'grab', elements: grabElements, stones: grabStones }), [grabElements, grabStones])
  const grabRef = useRef(grab)
  grabRef.current = grab
  const grabJson = JSON.stringify(grab)

  const removeLabel = t('studioModelDelete')
  const copyLabel = t('studioModelDuplicate')
  const select = useMemo(() => ({ type: 'select', item: selected, labels: { remove: removeLabel, copy: copyLabel } }), [selected, removeLabel, copyLabel])
  const selectRef = useRef(select)
  selectRef.current = select
  const selectJson = JSON.stringify(select)

  useImperativeHandle(
    handleRef,
    () => ({
      dropHover: (x: number, y: number) => send(ref.current, { type: 'dropHover', x, y }),
      dropEnd: () => send(ref.current, { type: 'dropEnd' }),
      drop: (x: number, y: number, kind: 'stone' | 'element', item: Record<string, unknown>) => send(ref.current, { type: 'drop', x, y, kind, item }),
    }),
    [],
  )

  const html = useMemo(() => studioViewerHtml({ itemType }), [itemType])
  const htmlRev = `studio-${itemType}-parametric-v29`
  const baseUrl = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
  const layout = useRef({ width: 0, height: 0 })

  useEffect(() => {
    ready.current = false
  }, [htmlRev])

  useEffect(() => {
    if (!ready.current) return
    send(ref.current, designRef.current)
  }, [designJson])

  useEffect(() => {
    if (!ready.current) return
    send(ref.current, editRef.current)
  }, [editJson])

  // After the design (declared after it): the page tags the elements of the piece it last built.
  useEffect(() => {
    if (!ready.current) return
    send(ref.current, grabRef.current)
  }, [grabJson])

  useEffect(() => {
    if (!ready.current) return
    send(ref.current, selectRef.current)
  }, [selectJson])

  return (
    <View
      style={styles.wrap}
      pointerEvents={interactive ? 'auto' : 'none'}
      collapsable={false}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout
        layout.current = { width, height }
        send(ref.current, { type: 'resize', width, height })
      }}
    >
      <StudioWebView
        key={htmlRev}
        ref={ref}
        originWhitelist={['*']}
        source={{ html, baseUrl }}
        style={styles.web}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        javaScriptEnabled
        allowsInlineMediaPlayback
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        mixedContentMode="always"
        nestedScrollEnabled
        directionalLockEnabled={false}
        onMessage={(event: WebViewMessageEvent) => {
          const data = event.nativeEvent.data
          if (typeof data === 'string' && data.startsWith('error:')) {
            console.warn('[studio-viewer]', data)
            return
          }
          if (typeof data === 'string' && data.startsWith('placement:')) {
            const placement = placementFromMessage(data)
            if (placement) onPlacementRef.current?.(placement)
            return
          }
          if (typeof data === 'string' && data.startsWith('select:')) {
            const item = selectFromMessage(data)
            if (item || data === 'select:null') onSelectRef.current?.(item)
            return
          }
          if (typeof data === 'string' && data.startsWith('action:')) {
            const action = actionFromMessage(data)
            if (action) onActionRef.current?.(action)
            return
          }
          if (typeof data === 'string' && data.startsWith('drop:')) {
            const result = dropFromMessage(data)
            if (result) onDropRef.current?.(result)
            return
          }
          if (data !== 'ready') return
          ready.current = true
          if (layout.current.width > 0) {
            send(ref.current, { type: 'resize', width: layout.current.width, height: layout.current.height })
          }
          send(ref.current, designRef.current)
          send(ref.current, editRef.current)
          send(ref.current, grabRef.current)
          send(ref.current, selectRef.current)
        }}
      />
      {/* Front / side / top: one tap turns the model square to that view, out of any zoom (the client's notes of 23.11, 17.12). */}
      <View style={styles.viewStack} pointerEvents="box-none">
        {VIEW_BUTTONS.map(({ view, labelKey }) => (
          <Pressable
            key={view}
            onPress={() => send(ref.current, { type: 'view', view })}
            hitSlop={8}
            style={styles.viewBtn}
            accessibilityRole="button"
            accessibilityLabel={t(labelKey)}
          >
            <Text style={styles.viewLabel}>{t(labelKey)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    width: '100%',
    backgroundColor: '#F6F2FF',
    overflow: 'hidden',
  },
  web: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  viewStack: {
    position: 'absolute',
    right: 12,
    top: 12,
    zIndex: 4,
    gap: 8,
    alignItems: 'stretch',
  },
  viewBtn: {
    minWidth: 64,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.brand,
    alignItems: 'center',
  },
  viewLabel: {
    fontFamily: 'Heebo',
    fontSize: 12,
    fontWeight: '600',
    color: colors.brand,
  },
})
