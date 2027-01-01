import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { formatClock } from '../constants/fasting'

export default function FastRing({
  size = 240,
  progress = 0,
  elapsedMs = 0,
  status = 'READY',
  subtitle = 'Ready when you are',
  detail = 'Your body is digesting',
  color = '#a78bfa',
}) {
  const stroke = size * 0.055
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(Math.max(progress, 0), 1)
  const offset = circumference * (1 - clamped)
  const cx = size / 2

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={cx} cy={cx} r={radius} fill='none' stroke='rgba(255,255,255,0.12)' strokeWidth={stroke} />
        <Circle
          cx={cx}
          cy={cx}
          r={radius}
          fill='none'
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap='round'
          rotation='-90'
          origin={`${cx}, ${cx}`}
        />
      </Svg>
      <Text style={styles.status}>{status}</Text>
      <Text style={styles.clock}>{formatClock(elapsedMs)}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  status: { color: 'rgba(255,255,255,0.55)', letterSpacing: 2.4, fontSize: 11, fontWeight: '700' },
  clock: { color: '#fff', fontSize: 42, fontWeight: '200', letterSpacing: -1, marginTop: 4 },
  subtitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginTop: 6, textAlign: 'center', paddingHorizontal: 24 },
  detail: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 4, textAlign: 'center', paddingHorizontal: 28 },
})
