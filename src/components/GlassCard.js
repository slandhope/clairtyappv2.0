import { View } from 'react-native'

// Expo Go on iOS 26 can report GlassView as available while children paint empty,
// which looks like a blank wallpaper screen. Always use a solid card here.
export default function GlassCard({ children, style, padding = 16, borderRadius = 20 }) {
  return (
    <View
      style={[
        {
          borderRadius,
          padding,
          marginBottom: 16,
          backgroundColor: 'rgba(18,18,28,0.92)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.16)',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}
