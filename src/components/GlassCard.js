import { View } from 'react-native'
import { UI } from '../constants/ui'

// Expo Go on iOS 26 can report GlassView as available while children paint empty,
// which looks like a blank wallpaper screen. Always use a solid card here.
export default function GlassCard({ children, style, padding = UI.pad, borderRadius = UI.radius }) {
  return (
    <View
      style={[
        {
          borderRadius,
          padding,
          marginBottom: UI.gap,
          backgroundColor: UI.card,
          borderWidth: 1,
          borderColor: UI.cardBorder,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}
