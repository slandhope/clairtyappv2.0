import { View } from 'react-native'
import { UI } from '../constants/ui'

const BASE = {
  backgroundColor: UI.card,
  borderWidth: 1,
  borderColor: UI.cardBorder,
  overflow: 'hidden',
}

export function SolidSurface({ children, style }) {
  return <View style={[BASE, style]}>{children}</View>
}

export default SolidSurface
