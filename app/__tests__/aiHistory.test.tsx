import { Alert, Image, Pressable } from 'react-native'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { StudioAiHistory } from '../src/components/studio/StudioAiHistory'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))

/** The client's images §3: earlier pictures seen again, one picked, one reported as not matching. */
describe('the AI pictures made for a design', () => {
  const jobs = [
    { id: 'j2', outputUrl: '/uploads/u2/content?exp=1&sig=b', outputUploadId: 'u2', reportedAt: null },
    { id: 'j1', outputUrl: '/uploads/u1/content?exp=1&sig=a', outputUploadId: 'u1', reportedAt: '2026-12-10T10:00:00.000Z' },
  ]
  const render = async (props: Partial<React.ComponentProps<typeof StudioAiHistory>> = {}) => {
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = create(<StudioAiHistory jobs={jobs} onPick={jest.fn()} onReport={jest.fn()} {...props} />)
    })
    return tree
  }

  it('shows each picture, newest first; a tap picks it as the inspiration picture', async () => {
    const onPick = jest.fn()
    const tree = await render({ onPick })
    const pictures = tree.root.findAllByType(Image)
    expect(pictures.map((p) => (p.props.source as { uri: string }).uri)).toEqual([expect.stringContaining('/uploads/u2/'), expect.stringContaining('/uploads/u1/')])
    await act(async () => tree.root.findAll((n) => n.props.testID === 'ai-pick-j2' && n.props.onPress)[0].props.onPress())
    expect(onPick).toHaveBeenCalledWith(jobs[0])
  })

  it('a picture is reported with a reason picked from the list; one reported says so and is not reported again', async () => {
    const onReport = jest.fn()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    const tree = await render({ onReport })
    await act(async () => tree.root.findAll((n) => n.props.testID === 'ai-report-j2' && n.props.onPress)[0].props.onPress())
    const [title, , buttons] = alert.mock.calls[0] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('studioAiReportTitle'))
    expect(buttons.map((b) => b.text)).toEqual([
      t('studioAiReportProngs'),
      t('studioAiReportStones'),
      t('studioAiReportMetal'),
      t('studioAiReportOther'),
      t('cancel'),
    ])
    await act(async () => buttons[0].onPress!())
    expect(onReport).toHaveBeenCalledWith(jobs[0], t('studioAiReportProngs'))
    // The one reported before: no report button, "reported" instead.
    expect(tree.root.findAll((n) => n.props.testID === 'ai-report-j1')).toHaveLength(0)
    expect(tree.root.findAll((n) => n.props.children === t('studioAiReported'))).not.toHaveLength(0)
    alert.mockRestore()
  })

  it('no pictures yet: nothing shown', async () => {
    const tree = await render({ jobs: [] })
    expect(tree.root.findAllByType(Pressable)).toHaveLength(0)
  })
})
