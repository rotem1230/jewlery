import * as sales from '../src/lib/subscriptionSales'
import { Alert, Linking, Share, type AlertButton } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { shareDesign, unlockDesign, updateDesign } from '../src/api/designs'
import { createRenderJob, waitForRenderJob } from '../src/api/renderJobs'
import { DesignExtras } from '../src/components/designs/DesignExtras'
import { SizeChooser } from '../src/components/ui/SizeChooser'
import { ApiError } from '../src/lib/api'
import { t } from '../src/i18n'
import type { DesignDetail } from '../src/types/api'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('../src/api/designs', () => ({ shareDesign: jest.fn(), unlockDesign: jest.fn(), updateDesign: jest.fn() }))
jest.mock('../src/api/renderJobs', () => ({ createRenderJob: jest.fn(), waitForRenderJob: jest.fn() }))
jest.setTimeout(60_000)

const design = {
  id: 'd1',
  version: 4,
  itemType: { id: 'r', code: 'RING', labelHe: 'טבעת', labelEn: 'Ring' },
  parameters: { size: { standard: 'IL', sizeCode: '54.5', bandWidthMm: 5 }, metal: { metalCode: 'SILVER' } },
  jewelerNotes: 'עדין',
  lockedFields: [],
} as unknown as DesignDetail

let alert: jest.SpyInstance
beforeEach(() => {
  jest.clearAllMocks()
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  ;(updateDesign as jest.Mock).mockResolvedValue({})
})
afterEach(() => alert.mockRestore())

const onChanged = jest.fn(async () => undefined)
const onShow = jest.fn()
const onPlans = jest.fn()
async function render(props: Partial<React.ComponentProps<typeof DesignExtras>> = {}): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<DesignExtras design={design} editable onChanged={onChanged} onShow={onShow} onPlans={onPlans} {...props} />)
  })
  return tree
}
const find = (tree: ReactTestRenderer, testID: string) => tree.root.findAll((n) => n.props.testID === testID)
const press = (tree: ReactTestRenderer, testID: string) => act(async () => find(tree, testID)[0].props.onPress())
const choose = (text: string) => act(async () => (alert.mock.calls.at(-1)![2] as AlertButton[]).find((b) => b.text === text)!.onPress!())

describe("what moved out of the studio into the design's details (17.12)", () => {
  it('can share a chosen visualization without changing the notes', async () => {
    const tree = await render({ design: { ...design, jewelerVisualizationOptions: [{ id: 'w', url: 'https://example.org/render', personal: true }] } })
    expect(find(tree, 'save-notes')).toHaveLength(0)
    await press(tree, 'jeweler-visualization-w')
    await press(tree, 'save-notes')
    expect(updateDesign).toHaveBeenCalledWith('d1', { version: 4, jewelerNotes: 'עדין', jewelerVisualizationId: 'w' })
  })

  it('notes to the jeweler: saved once changed', async () => {
    const tree = await render()
    expect(find(tree, 'save-notes')).toHaveLength(0)
    await act(async () => find(tree, 'jeweler-notes')[0].props.onChangeText(' עדין ומבריק '))
    await press(tree, 'save-notes')
    expect(updateDesign).toHaveBeenCalledWith('d1', { version: 4, jewelerNotes: 'עדין ומבריק' })
    expect(onChanged).toHaveBeenCalled()
  })

  it("the piece's size, the rest of the design kept; a locked one is opened first", async () => {
    const tree = await render()
    await press(tree, 'change-size')
    const chooser = tree.root.findByType(SizeChooser)
    expect(chooser.props.initial).toBe(54.5)
    await act(async () => chooser.props.onChange(56))
    await press(tree, 'save-size')
    expect(updateDesign).toHaveBeenCalledWith('d1', { version: 4, parameters: { ...design.parameters, size: { standard: 'IL', sizeCode: '56', bandWidthMm: 5 } } })
    expect(unlockDesign).not.toHaveBeenCalled()

    ;(unlockDesign as jest.Mock).mockResolvedValue({ version: 5 })
    const locked = await render({ design: { ...design, lockedFields: ['size'] } as DesignDetail })
    await press(locked, 'change-size')
    await press(locked, 'save-size')
    expect(unlockDesign).toHaveBeenCalledWith('d1', { fields: ['size'] })
    expect((updateDesign as jest.Mock).mock.calls[1][1].version).toBe(5)
  })

  it('a size that is not one is not saved; earrings have none', async () => {
    const tree = await render()
    await press(tree, 'change-size')
    await act(async () => tree.root.findByType(SizeChooser).props.onChange(null))
    expect(find(tree, 'save-size')[0].props.disabled).toBe(true)
    const earrings = await render({ design: { ...design, itemType: { ...design.itemType, code: 'EARRINGS' } } as DesignDetail })
    expect(find(earrings, 'change-size')).toHaveLength(0)
  })

  it('a design that cannot be changed is still shared and exported', async () => {
    const tree = await render({ editable: false })
    expect([find(tree, 'jeweler-notes').length, find(tree, 'change-size').length]).toEqual([0, 0])
    ;(shareDesign as jest.Mock).mockResolvedValue({ url: 'https://x.test/s/1' })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
    await press(tree, 'design-share')
    expect(share.mock.calls[0][0]).toMatchObject({ url: 'https://x.test/s/1' })
  })

  it.each([true, false])('shows a picture, opens a model, offers a plan only with sales enabled (%s)', async (enabled) => {
    const policy = jest.spyOn(sales, 'canSellSubscriptions').mockReturnValue(enabled)
    const tree = await render()
    await press(tree, 'design-export')
    expect(alert.mock.calls[0][1]).toBe(t('studioExportExplain'))
    ;(createRenderJob as jest.Mock).mockResolvedValue({ id: 'j' })
    ;(waitForRenderJob as jest.Mock).mockResolvedValue({ status: 'SUCCEEDED', outputUrl: 'https://x.test/f' })
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    await choose(t('studioExportStl'))
    expect(open).toHaveBeenCalledWith('https://x.test/f')
    await press(tree, 'design-export')
    await choose(t('studioExportPng'))
    expect(onShow).toHaveBeenCalledWith('https://x.test/f')
    ;(createRenderJob as jest.Mock).mockRejectedValue(new ApiError(403, '/render-jobs', JSON.stringify({ code: 'PAYWALL' })))
    await press(tree, 'design-export')
    await choose(t('studioExportPng'))
    if (enabled) {
      await choose(t('studioPaywallCta'))
      expect(onPlans).toHaveBeenCalled()
    } else {
      expect(alert.mock.calls.at(-1)![1]).toBe(t('featureUnavailable'))
      expect(alert.mock.calls.at(-1)![2]).toBeUndefined()
      expect(onPlans).not.toHaveBeenCalled()
    }
    policy.mockRestore()
  })
})
