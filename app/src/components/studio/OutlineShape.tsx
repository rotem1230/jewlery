import Svg, { Path } from 'react-native-svg'

/** A personal element's silhouette, as it will be cut in the metal. */
export function OutlineShape({ outline, size }: { outline: number[][][]; size: number }) {
  // The outline's y goes up, the drawing's goes down.
  const d = outline.map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join('L')}Z`).join('')
  return (
    <Svg width={size} height={size} viewBox="-1.05 -1.05 2.1 2.1">
      <Path d={d} fill="#D9B44A" fillRule="evenodd" />
    </Svg>
  )
}
