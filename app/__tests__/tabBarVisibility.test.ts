jest.mock('@react-navigation/native', () => ({
  // As the library reads it: the nested navigator's focused route, undefined before it is drawn.
  getFocusedRouteNameFromRoute: (route: { state?: { index: number; routes: Array<{ name: string }> } }) => route.state?.routes[route.state.index]?.name,
}))
import { tabBarStyleOn } from '../src/navigation/tabBarVisibility'

const route = (name: string, nested?: string) => ({ key: name, name, ...(nested ? { state: { index: 0, routes: [{ name: nested }] } } : {}) }) as never

/** The notes of 17.12: home, my designs, chats and settings have the bottom bar; no other screen. */
it('the bar shows on the tab\'s own screens only, before and after its stack is drawn', () => {
  expect(tabBarStyleOn(route('Home'), ['HomeMain'])).toBeUndefined()
  expect(tabBarStyleOn(route('Home', 'HomeMain'), ['HomeMain'])).toBeUndefined()
  for (const screen of ['CategorySelect', 'SizeSelect', 'StyleSelect', 'MeasurementGuide', 'DesignStudio', 'Faq']) {
    expect(tabBarStyleOn(route('Home', screen), ['HomeMain'])).toEqual({ display: 'none' })
  }
  expect(tabBarStyleOn(route('MyDesigns', 'DesignDetails'), ['DesignsList', 'DesignDetails'])).toBeUndefined()
})
