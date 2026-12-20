/**
 * The studio's bar and its trays (the client's notes and drawings of 17.12): at most ten buttons a
 * piece, the last one "✓". A button opens its tray above the bar; a tray that goes on ("a tray
 * that continues another") takes its place, with a way back.
 */
import { SETTINGS, settingDef } from '@/src/lib/jewelryCatalog.generated'
import type { TranslationKey } from '@/src/i18n'
import type { StudioItemType } from '@/src/lib/studioParams'

export type StudioTabId = 'shape' | 'clasp' | 'chain' | 'size' | 'metal' | 'finish' | 'heads' | 'stones' | 'elements' | 'render'

/** The most buttons on the bar, "✓" included. */
export const MAX_BAR_BUTTONS = 10

const RING: readonly StudioTabId[] = ['shape', 'size', 'metal', 'finish', 'heads', 'stones', 'elements', 'render']
const EARRINGS: readonly StudioTabId[] = ['clasp', 'metal', 'finish', 'heads', 'stones', 'elements', 'render']
const CHAINED: readonly StudioTabId[] = ['clasp', 'chain', 'size', 'metal', 'finish', 'heads', 'stones', 'elements', 'render']

/** The bar's buttons for a piece, from the right, in the client's order; "✓" comes after them. */
export function studioTabs(itemType: StudioItemType): readonly StudioTabId[] {
  if (itemType === 'RING') return RING
  return itemType === 'EARRINGS' ? EARRINGS : CHAINED
}

export const TAB_LABEL: Record<StudioTabId, TranslationKey> = {
  shape: 'trayShape',
  clasp: 'trayClasp',
  chain: 'trayChain',
  size: 'traySize',
  metal: 'trayMetal',
  finish: 'trayFinish',
  heads: 'trayHeads',
  stones: 'trayStones',
  elements: 'trayElements',
  render: 'trayRender',
}

export const TAB_HELP: Record<StudioTabId, TranslationKey> = {
  shape: 'trayShapeHelp',
  clasp: 'trayClaspHelp',
  chain: 'trayChainHelp',
  size: 'traySizeHelp',
  metal: 'trayMetalHelp',
  finish: 'trayFinishHelp',
  heads: 'trayHeadsHelp',
  stones: 'trayStonesHelp',
  elements: 'trayElementsHelp',
  render: 'trayRenderHelp',
}

/** A tray and, when it goes on, which of its steps is shown. */
export type TrayState =
  | { tab: Exclude<StudioTabId, 'heads' | 'stones' | 'elements' | 'render' | 'chain'> }
  | { tab: 'chain'; step: 'styles' | 'beads' }
  | { tab: 'heads'; step: 'list' }
  | { tab: 'heads'; step: 'where'; headCode: string }
  | { tab: 'heads'; step: 'row' }
  | { tab: 'stones'; step: 'list' | 'color' | 'cut' | 'size'; previewCode?: string }
  | { tab: 'elements'; step: 'list' | 'size' | 'ai' }
  | { tab: 'render'; step: 'source' | 'prompt' }

export function firstStep(tab: StudioTabId): TrayState {
  if (tab === 'chain') return { tab, step: 'styles' }
  if (tab === 'heads' || tab === 'stones' || tab === 'elements') return { tab, step: 'list' }
  if (tab === 'render') return { tab, step: 'source' }
  return { tab }
}

/** The tray before this one, or null: it is a button's own first tray. */
export function previousStep(tray: TrayState, rowChosen = false): TrayState | null {
  switch (tray.tab) {
    case 'chain':
      return tray.step === 'beads' ? { tab: 'chain', step: 'styles' } : null
    case 'heads':
      return tray.step === 'list' ? null : { tab: 'heads', step: 'list' }
    case 'stones':
      if (tray.step === 'size') return { tab: 'stones', step: rowChosen ? 'color' : 'cut' }
      if (tray.step === 'cut') return { tab: 'stones', step: 'color' }
      return tray.step === 'color' ? { tab: 'stones', step: 'list' } : null
    case 'elements':
      return tray.step === 'list' ? null : { tab: 'elements', step: 'list' }
    case 'render':
      return tray.step === 'prompt' ? { tab: 'render', step: 'source' } : null
    default:
      return null
  }
}

/**
 * The row of small stones that goes with a setting (the client's drawing: a setting put on the side
 * as a row): the row style held in the same kind of metal.
 */
const ROW_OF_HEAD: Readonly<Record<string, string>> = {
  BASKET: 'BAND_SHARED_PRONG',
  PEG_HEAD: 'BAND_SURFACE_PRONG',
  DECORATIVE: 'BAND_SCALLOP',
  BEZEL: 'BAND_BEZEL',
  HALF_BEZEL: 'BAND_BEZEL',
  BAR_CHANNEL: 'BAND_BAR',
  BRIGHT_CUT: 'BAND_BEAD_BRIGHT_CUT',
  BRIDGE_ACCENT: 'BAND_SHARED_PRONG',
  ILLUSION: 'BAND_SURFACE_PRONG',
  CHANNEL: 'BAND_CHANNEL',
  TRELLIS: 'BAND_FRENCH_V_SPLIT',
  DOUBLE_PRONG: 'BAND_SURFACE_PRONG',
  DOUBLE_CLAW_PRONG: 'BAND_FISHTAIL',
  V_PRONG: 'BAND_FRENCH_V_SPLIT',
}

export function rowForHead(headCode: string): string {
  const row = ROW_OF_HEAD[headCode]
  return row && settingDef(row)?.kind === 'BAND' ? row : SETTINGS.find((s) => s.kind === 'BAND')!.code
}
