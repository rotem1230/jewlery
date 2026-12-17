import { getFocusedRouteNameFromRoute, type RouteProp, type ParamListBase } from '@react-navigation/native'

/**
 * The bottom bar shows on the tabs' own screens only (the client's notes of 17.12): home, my
 * designs (with a design's details, as she listed), chats and settings; everywhere else it is
 * hidden. `shownOn[0]` is the tab's first screen, where nothing is focused yet.
 */
export function tabBarStyleOn(route: RouteProp<ParamListBase>, shownOn: readonly string[]): { display: 'none' } | undefined {
  const focused = getFocusedRouteNameFromRoute(route) ?? shownOn[0]
  return shownOn.includes(focused) ? undefined : { display: 'none' }
}
