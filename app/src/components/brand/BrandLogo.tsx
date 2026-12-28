import { Image, View } from 'react-native'
import { cn } from '@/src/lib/cn'
import logoSource from '../../../assets/images/myjewel-logo.png'

/** The MyJewel mark's own size at 1x. */
const LOGO_WIDTH = 150
const LOGO_HEIGHT = 48

type BrandLogoProps = {
  className?: string
  size?: 'sm' | 'md'
}

/** The MyJewel mark (the client's logo of 17.12), at the head of every screen. */
export function BrandLogo({ className, size = 'md' }: BrandLogoProps) {
  const scale = (size === 'sm' ? 0.7 : 1) * 1.02
  const width = Math.round(LOGO_WIDTH * scale)
  const height = Math.round(LOGO_HEIGHT * scale)

  return (
    <View
      className={cn('items-center', className)}
      accessibilityRole="image"
      accessibilityLabel="MyJewel"
    >
      <Image
        source={logoSource}
        style={{ width, height }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  )
}
