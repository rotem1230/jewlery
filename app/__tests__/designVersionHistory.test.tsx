import { Alert, Text } from 'react-native'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { DesignVersionHistory } from '../src/components/designs/DesignVersionHistory'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))

/** QA 02.06: the design's versions, and an earlier one brought back. */
describe('the version history of a design', () => {
  const versions = [
    { id: 'v3', versionNumber: 3, status: 'DRAFT', createdAt: '2026-12-10T09:05:00.000Z' },
    { id: 'v2', versionNumber: 2, status: 'DRAFT', createdAt: '2026-12-09T18:30:00.000Z' },
    { id: 'v1', versionNumber: 1, status: 'DRAFT', createdAt: '2026-12-08T08:00:00.000Z' },
  ]
  const render = async (props: Partial<React.ComponentProps<typeof DesignVersionHistory>> = {}) => {
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = create(<DesignVersionHistory versions={versions} currentVersion={3} onRestore={jest.fn()} {...props} />)
    })
    return tree
  }
  const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => node.props.children).flat().join(' ')

  it('lists each version with its number and day, the current one marked; the others can be brought back once confirmed', async () => {
    const onRestore = jest.fn()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    const tree = await render({ onRestore })
    expect(texts(tree)).toContain(t('designVersionHistoryTitle'))
    expect(texts(tree)).toContain(`${t('designVersionLabel')} 2`)
    expect(texts(tree)).toContain('09.12.2026')
    expect(texts(tree)).toContain(t('designVersionCurrent'))
    // The current version has nothing to bring back.
    expect(tree.root.findAll((n) => n.props.testID === 'restore-3')).toHaveLength(0)
    await act(async () => tree.root.findAll((n) => n.props.testID === 'restore-2' && n.props.onPress)[0].props.onPress())
    const [title, , buttons] = alert.mock.calls[0] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('designVersionRestoreTitle'))
    expect(onRestore).not.toHaveBeenCalled()
    await act(async () => buttons.find((b) => b.text === t('designVersionRestoreCta'))!.onPress!())
    expect(onRestore).toHaveBeenCalledWith(2)
    alert.mockRestore()
  })

  it('a design that cannot be changed lists its versions without bringing any back; one version: nothing shown', async () => {
    expect((await render({ readOnly: true })).root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('restore-'))).toHaveLength(0)
    expect((await render({ versions: versions.slice(0, 1) })).root.findAllByType(Text)).toHaveLength(0)
  })
})
