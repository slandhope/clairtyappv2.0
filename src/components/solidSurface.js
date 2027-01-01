import { View } from 'react-native'

const BASE = {
  backgroundColor: 'rgba(18,18,28,0.92)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.16)',
  overflow: 'hidden',
}

export function SolidSurface({ children, style }) {
  return <View style={[BASE, style]}>{children}</View>
}

export default SolidSurface
