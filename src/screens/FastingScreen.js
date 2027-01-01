import { Feather } from '@expo/vector-icons'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import * as Haptics from 'expo-haptics'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import FastRing from '../components/FastRing'
import GlassCard from '../components/GlassCard'
import WallpaperScreen from '../components/WallpaperScreen'
import {
  ALL_LENGTHS,
  EXTENDED_DISCLAIMER,
  LENGTH_HINTS,
  LONGER_LENGTHS,
  MEDICAL_DISCLAIMER,
  STANDARD_LENGTHS,
  coachingForElapsed,
  formatHoursLabel,
  formatTime,
  formatWhen,
  hourByHourLines,
} from '../constants/fasting'
import { useTheme } from '../hooks/useTheme'
import { ensureTodayFastPlan, setCoachIntent } from '../utils/fastingCoach'
import { ensureTodayWeightPlan, loadWeightGoal } from '../utils/weightGoal'

function Stepper({ label, value, onChange, min, max }) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.max(min, value - 1))}>
          <Text style={styles.stepBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.stepValue}>{String(value).padStart(2, '0')}</Text>
        <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.min(max, value + 1))}>
          <Text style={styles.stepBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

export default function FastingScreen({ fasting, data, wallpaper }) {
  const navigation = useNavigation()
  const { accent } = useTheme()
  const [now, setNow] = useState(() => Date.now())
  const [showLengths, setShowLengths] = useState(false)
  const [showAlready, setShowAlready] = useState(false)
  const [hoursAgo, setHoursAgo] = useState(2)
  const [minsAgo, setMinsAgo] = useState(0)
  const [planHour, setPlanHour] = useState(() => (
    Number.isFinite(fasting.plannedStartHour) ? fasting.plannedStartHour : new Date().getHours()
  ))
  const [planMinute, setPlanMinute] = useState(() => (
    Number.isFinite(fasting.plannedStartMinute) ? fasting.plannedStartMinute : new Date().getMinutes()
  ))
  const [showHours, setShowHours] = useState(false)
  const [showEnd, setShowEnd] = useState(false)
  const [pendingHours, setPendingHours] = useState(null)
  const [weightPlan, setWeightPlan] = useState(null)
  const [fastPlan, setFastPlan] = useState(null)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  useFocusEffect(
    useCallback(() => {
      if (Number.isFinite(fasting.plannedStartHour)) setPlanHour(fasting.plannedStartHour)
      if (Number.isFinite(fasting.plannedStartMinute)) setPlanMinute(fasting.plannedStartMinute)
      ;(async () => {
        const stored = await loadWeightGoal()
        if (stored) setWeightPlan(await ensureTodayWeightPlan({ data, fasting, tryApi: true }))
        setFastPlan(await ensureTodayFastPlan({ fasting, data, tryApi: true }))
      })()
    }, [fasting.plannedStartHour, fasting.plannedStartMinute, data, fasting])
  )

  const active = fasting.active
  const elapsedMs = active ? Math.max(0, now - active.startedAt) : 0
  const goalHours = active ? active.goalHours : fasting.goalHours
  const progress = goalHours ? elapsedMs / (goalHours * 36e5) : 0
  const coach = coachingForElapsed(elapsedMs, goalHours)
  const plannedStart = useMemo(() => {
    const d = new Date(now)
    d.setHours(planHour, planMinute, 0, 0)
    if (d.getTime() < now - 60 * 1000) d.setDate(d.getDate() + 1)
    return d.getTime()
  }, [now, planHour, planMinute])

  const lengths = fasting.showLonger ? ALL_LENGTHS : STANDARD_LENGTHS
  const hoursList = hourByHourLines(goalHours, elapsedMs)
  const localPlan = fastPlan || {
    hours: 14,
    summary: 'Fallback fast: 14 hours.',
    why: 'Coach could not reach Claude. Using a 14-hour fallback window until Claude is reachable.',
  }

  const askCoach = async (intent = 'fast-plan') => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    await setCoachIntent(intent)
    navigation.navigate('Coach')
  }

  const pickLength = async (hours) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    if (hours > 24) {
      setPendingHours(hours)
      return
    }
    fasting.setGoalHours(hours)
    setShowLengths(false)
  }

  const handleStart = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    fasting.startFast(Date.now(), 'start')
  }

  const handleAlready = async () => {
    const startedAt = Date.now() - (hoursAgo * 60 + minsAgo) * 60 * 1000
    if (startedAt > Date.now()) return
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    fasting.startFast(startedAt, 'already')
    setShowAlready(false)
  }

  const handleEnd = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    setShowEnd(true)
  }

  if (!fasting.loaded) {
    return (
      <WallpaperScreen wallpaper={wallpaper}>
        <View style={styles.loading}>
          <Text style={styles.muted}>Loading fast…</Text>
        </View>
      </WallpaperScreen>
    )
  }

  return (
    <WallpaperScreen wallpaper={wallpaper}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>CLARITY FAST</Text>
              <Text style={styles.title}>{active ? 'Fast in progress' : 'Ready when you are'}</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('FastingHistory')} style={styles.iconBtn}>
              <Feather name='clock' size={18} color='#fff' />
            </TouchableOpacity>
          </View>

          {!fasting.disclaimerDismissed && (
            <GlassCard>
              <Text style={styles.disclaimer}>{MEDICAL_DISCLAIMER}</Text>
              <TouchableOpacity onPress={fasting.dismissDisclaimer}>
                <Text style={[styles.link, { color: accent.primary }]}>Got it</Text>
              </TouchableOpacity>
            </GlassCard>
          )}

          {weightPlan?.goal ? (
            <GlassCard>
              <Text style={styles.cardTitle}>Today’s weight-goal fast</Text>
              <Text style={styles.body}>
                {active
                  ? `This fast is part of today’s plan for ${weightPlan.goal.label}.`
                  : `Coach set a ${weightPlan.fastHours}h window for ${weightPlan.goal.label}. You can still customize the length.`}
              </Text>
              {(weightPlan.todayActions || []).slice(0, 4).map((line) => (
                <Text key={line} style={styles.muted}>• {line}</Text>
              ))}
              {weightPlan.source !== 'claude' ? (
                <Text style={[styles.muted, { marginTop: 8 }]}>{weightPlan.coachNote}</Text>
              ) : weightPlan.coachNote ? (
                <Text style={[styles.body, { marginTop: 8 }]}>{weightPlan.coachNote}</Text>
              ) : null}
              {weightPlan.timeline?.label ? (
                <Text style={[styles.body, { marginTop: 8 }]}>{weightPlan.timeline.label}</Text>
              ) : null}
              <Text style={[styles.muted, { marginTop: 8 }]}>{weightPlan.paceNote}</Text>
            </GlassCard>
          ) : null}

          <GlassCard>
            <Text style={styles.cardTitle}>{active ? 'Coach during this fast' : 'Ask Coach for a plan'}</Text>
            <Text style={styles.body}>
              {active
                ? `Hour ${coach.hourNow}: ${coach.stageTitle}. ${coach.stageBody}`
                : `${localPlan.summary} ${localPlan.why}`}
            </Text>
            <Text style={styles.muted}>
              {active
                ? 'Open Coach for what this hour means, what to do, and questions.'
                : localPlan.source === 'claude'
                  ? 'Claude picked this starting window from your habits and recent fasts. You can accept it or customize length and start time.'
                  : 'Coach could not reach Claude. You can still use the 14-hour fallback or customize length and start time.'}
            </Text>
            <TouchableOpacity
              style={{ marginTop: 12 }}
              onPress={() => askCoach(active ? 'fast-guidance' : 'fast-plan')}
              activeOpacity={0.85}
            >
              <LinearGradient colors={accent.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.startBtn}>
                <Feather name='message-circle' size={16} color='#fff' />
                <Text style={styles.startBtnText}>{active ? 'Ask Coach what to do' : 'Ask Coach for a plan'}</Text>
              </LinearGradient>
            </TouchableOpacity>
            <Text style={[styles.muted, { marginTop: 10 }]}>{MEDICAL_DISCLAIMER}</Text>
          </GlassCard>

          <View style={styles.ringWrap}>
            <FastRing
              progress={active ? progress : 0}
              elapsedMs={elapsedMs}
              status={active ? (coach.goalReached ? 'GOAL REACHED' : 'FASTING') : 'READY'}
              subtitle={active ? (coach.goalReached ? 'You can end whenever you feel ready' : coach.stageTitle) : 'Start when your last meal is done'}
              detail={active ? coach.stageBody : 'Your body is digesting'}
              color={accent.primary}
            />
          </View>

          {!active ? (
            <View style={styles.actions}>
              <View style={styles.startRow}>
                <TouchableOpacity style={{ flex: 1 }} onPress={handleStart} activeOpacity={0.85}>
                  <LinearGradient colors={accent.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.startBtn}>
                    <Feather name='play' size={16} color='#fff' />
                    <Text style={styles.startBtnText}>Start fast ({fasting.goalHours}h)</Text>
                  </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity style={styles.chevronBtn} onPress={() => setShowLengths(true)}>
                  <Feather name='chevron-down' size={18} color='#fff' />
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowAlready(true)}>
                <Feather name='edit-2' size={14} color='#fff' />
                <Text style={styles.secondaryBtnText}>I already started</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.actions}>
              <Text style={styles.metaLine}>
                Started {formatWhen(active.startedAt)} · goal {formatTime(active.startedAt + goalHours * 36e5)}
              </Text>
              <TouchableOpacity onPress={handleEnd} activeOpacity={0.85}>
                <LinearGradient colors={['#fb7185', '#f472b6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.startBtn}>
                  <Feather name='square' size={14} color='#fff' />
                  <Text style={styles.startBtnText}>End fast</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          <GlassCard>
            <Text style={styles.cardTitle}>How long do you want to fast?</Text>
            <Text style={styles.muted}>
              {active
                ? `This fast is set for ${goalHours} hours.`
                : `If you start at ${formatTime(plannedStart)}, here is when each window ends.`}
            </Text>
            {!active && (
              <View style={styles.planRow}>
                <Stepper
                  label='Hour'
                  value={planHour}
                  onChange={(hour) => {
                    setPlanHour(hour)
                    fasting.setPlannedStart(hour, planMinute)
                  }}
                  min={0}
                  max={23}
                />
                <Stepper
                  label='Min'
                  value={planMinute}
                  onChange={(minute) => {
                    setPlanMinute(minute)
                    fasting.setPlannedStart(planHour, minute)
                  }}
                  min={0}
                  max={59}
                />
              </View>
            )}
            {lengths.map((hours) => {
              const endTs = (active ? active.startedAt : plannedStart) + hours * 36e5
              const selected = hours === fasting.goalHours
              return (
                <TouchableOpacity
                  key={hours}
                  disabled={!!active}
                  onPress={() => pickLength(hours)}
                  style={[styles.lengthRow, selected && { borderColor: accent.primary, backgroundColor: 'rgba(255,255,255,0.08)' }]}
                >
                  <View>
                    <Text style={styles.lengthHours}>{hours} hours</Text>
                    <Text style={styles.muted}>{LENGTH_HINTS[hours]}</Text>
                  </View>
                  <Text style={styles.lengthEnd}>{formatWhen(endTs)}</Text>
                </TouchableOpacity>
              )
            })}
            <TouchableOpacity onPress={() => fasting.setShowLonger(!fasting.showLonger)}>
              <Text style={[styles.link, { color: accent.primary }]}>
                {fasting.showLonger ? 'Hide longer fasts' : 'Show longer fasts'}
              </Text>
            </TouchableOpacity>
          </GlassCard>

          {active && (
            <GlassCard>
              <Text style={styles.cardTitle}>Hour {coach.hourNow}</Text>
              <Text style={styles.stageName}>{coach.stageTitle}</Text>
              <Text style={styles.body}>{coach.stageBody}</Text>
              <TouchableOpacity onPress={() => askCoach('fast-guidance')} style={{ marginBottom: 8 }}>
                <Text style={[styles.link, { color: accent.primary }]}>Open Coach for this hour</Text>
              </TouchableOpacity>
              <Text style={styles.muted}>
                {coach.goalReached
                  ? 'Goal reached. End when you are ready, or keep going if you planned a longer fast.'
                  : `${formatHoursLabel(coach.remainingHours)} left to your ${goalHours}h goal.`}
              </Text>
              <TouchableOpacity onPress={() => setShowHours(!showHours)} style={{ marginTop: 10 }}>
                <Text style={[styles.link, { color: accent.primary }]}>
                  {showHours ? 'Hide hour-by-hour notes' : 'Show hour-by-hour notes'}
                </Text>
              </TouchableOpacity>
              {showHours && hoursList.map((line) => (
                <View key={line.hour} style={[styles.hourRow, line.hour === coach.hourNow && styles.hourRowActive]}>
                  <Text style={styles.hourTitle}>{line.title}</Text>
                  <Text style={styles.muted}>{line.body}</Text>
                </View>
              ))}
            </GlassCard>
          )}

          <GlassCard>
            <View style={styles.streakHead}>
              <Text style={styles.cardTitle}>Daily streak</Text>
              <Text style={styles.muted}>Goal {fasting.goalHours}h</Text>
            </View>
            <View style={styles.statRow}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>TODAY</Text>
                <Text style={styles.statVal}>
                  {fasting.heatmap[fasting.heatmap.length - 1]?.hours
                    ? formatHoursLabel(fasting.heatmap[fasting.heatmap.length - 1].hours)
                    : active
                      ? formatHoursLabel(elapsedMs / 36e5)
                      : `${fasting.goalHours}h to go`}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>STREAK</Text>
                <Text style={styles.statVal}>{fasting.streak} days</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>THIS WEEK</Text>
                <Text style={styles.statVal}>{fasting.weekHits}/7</Text>
              </View>
            </View>
            <Text style={[styles.muted, { marginBottom: 10 }]}>
              A day counts when you save a completed fast. History stays on this device.
            </Text>
            <View style={styles.heatGrid}>
              {fasting.heatmap.map((day) => (
                <View
                  key={day.key}
                  style={[
                    styles.heatCell,
                    day.hours > 0 && { backgroundColor: day.metGoal ? accent.primary : 'rgba(167,139,250,0.35)' },
                    day.isToday && styles.heatToday,
                  ]}
                >
                  <Text style={styles.heatDay}>{day.date.getDate()}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          <TouchableOpacity onPress={() => navigation.navigate('FastingProtocol')}>
            <GlassCard>
              <View style={styles.navRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Longevity protocol</Text>
                  <Text style={styles.muted}>Multi-day checklist with variants, refeed notes, and a cycle log.</Text>
                </View>
                <Feather name='chevron-right' size={18} color='rgba(255,255,255,0.5)' />
              </View>
            </GlassCard>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.navigate('FastingHistory')}>
            <GlassCard>
              <View style={styles.navRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Track history</Text>
                  <Text style={styles.muted}>
                    {fasting.history.length
                      ? `${fasting.history.length} saved fast${fasting.history.length === 1 ? '' : 's'} on this device.`
                      : 'Completed fasts will show up here after you end one.'}
                  </Text>
                </View>
                <Feather name='chevron-right' size={18} color='rgba(255,255,255,0.5)' />
              </View>
            </GlassCard>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>

      <Modal visible={showLengths} transparent animationType='fade' onRequestClose={() => setShowLengths(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowLengths(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Fast length</Text>
            {STANDARD_LENGTHS.concat(fasting.showLonger ? LONGER_LENGTHS : []).map((hours) => (
              <TouchableOpacity key={hours} style={styles.modalItem} onPress={() => pickLength(hours)}>
                <Text style={styles.modalItemText}>{hours} hours</Text>
                <Text style={styles.muted}>{LENGTH_HINTS[hours]}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => { fasting.setShowLonger(true); }}>
              <Text style={[styles.link, { color: accent.primary, textAlign: 'center' }]}>Show longer fasts</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showAlready} transparent animationType='fade' onRequestClose={() => setShowAlready(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>When did you start?</Text>
            <Text style={styles.muted}>Enter how long ago the last meal ended.</Text>
            <View style={styles.planRow}>
              <Stepper label='Hours ago' value={hoursAgo} onChange={setHoursAgo} min={0} max={96} />
              <View style={styles.stepper}>
                <Text style={styles.stepperLabel}>Minutes</Text>
                <TextInput
                  value={String(minsAgo)}
                  onChangeText={(t) => setMinsAgo(Math.max(0, Math.min(59, parseInt(t || '0', 10) || 0)))}
                  keyboardType='number-pad'
                  style={styles.input}
                />
              </View>
            </View>
            <Text style={styles.muted}>
              Started around {formatWhen(now - (hoursAgo * 60 + minsAgo) * 60 * 1000)}
            </Text>
            <TouchableOpacity onPress={handleAlready} style={{ marginTop: 12 }}>
              <LinearGradient colors={accent.gradient} style={styles.startBtn}>
                <Text style={styles.startBtnText}>Start from that time</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowAlready(false)} style={{ marginTop: 10 }}>
              <Text style={[styles.muted, { textAlign: 'center' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showEnd} transparent animationType='fade' onRequestClose={() => setShowEnd(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{elapsedMs >= goalHours * 36e5 ? 'End this fast?' : 'End early?'}</Text>
            <Text style={styles.muted}>
              {elapsedMs >= goalHours * 36e5
                ? 'This fast will be saved to your on-device history.'
                : 'You have not reached the goal yet. Ending now still logs the time you fasted.'}
            </Text>
            <TouchableOpacity
              style={{ marginTop: 14 }}
              onPress={() => {
                fasting.endFast(Date.now())
                setShowEnd(false)
              }}
            >
              <LinearGradient colors={accent.gradient} style={styles.startBtn}>
                <Text style={styles.startBtnText}>End and save</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8 }]}
              onPress={() => {
                fasting.cancelFast()
                setShowEnd(false)
              }}
            >
              <Text style={styles.secondaryBtnText}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowEnd(false)} style={{ marginTop: 10 }}>
              <Text style={[styles.muted, { textAlign: 'center' }]}>Keep fasting</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={pendingHours != null} transparent animationType='fade' onRequestClose={() => setPendingHours(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Longer fast</Text>
            <Text style={styles.muted}>{EXTENDED_DISCLAIMER}</Text>
            <TouchableOpacity
              style={{ marginTop: 14 }}
              onPress={() => {
                fasting.setGoalHours(pendingHours)
                setPendingHours(null)
                setShowLengths(false)
              }}
            >
              <LinearGradient colors={accent.gradient} style={styles.startBtn}>
                <Text style={styles.startBtnText}>Use {pendingHours} hours</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setPendingHours(null)} style={{ marginTop: 10 }}>
              <Text style={[styles.muted, { textAlign: 'center' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </WallpaperScreen>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 160 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, marginTop: 8 },
  kicker: { color: 'rgba(255,255,255,0.5)', letterSpacing: 2, fontSize: 11, fontWeight: '700' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4, marginTop: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  disclaimer: { color: 'rgba(255,255,255,0.8)', fontSize: 13, lineHeight: 19 },
  link: { marginTop: 8, fontWeight: '700', fontSize: 13 },
  ringWrap: { alignItems: 'center', marginVertical: 8 },
  actions: { marginBottom: 16, gap: 10 },
  startRow: { flexDirection: 'row', gap: 8 },
  startBtn: { borderRadius: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  startBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  chevronBtn: { width: 48, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  secondaryBtn: { borderRadius: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(0,0,0,0.25)' },
  secondaryBtnText: { color: '#fff', fontWeight: '600' },
  metaLine: { color: 'rgba(255,255,255,0.7)', textAlign: 'center', fontSize: 12 },
  cardTitle: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 6 },
  muted: { color: 'rgba(255,255,255,0.55)', fontSize: 12, lineHeight: 18 },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 21, marginBottom: 8 },
  stageName: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 6 },
  planRow: { flexDirection: 'row', gap: 12, marginVertical: 10 },
  stepper: { flex: 1 },
  stepperLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 11, marginBottom: 6 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 6 },
  stepBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { color: '#fff', fontSize: 18 },
  stepValue: { color: '#fff', fontSize: 18, fontWeight: '600' },
  lengthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', marginTop: 8 },
  lengthHours: { color: '#fff', fontWeight: '700' },
  lengthEnd: { color: 'rgba(255,255,255,0.75)', fontSize: 12, maxWidth: 150, textAlign: 'right' },
  hourRow: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  hourRowActive: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 8 },
  hourTitle: { color: '#fff', fontWeight: '700', marginBottom: 4 },
  streakHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: 10 },
  statLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 10, letterSpacing: 0.6, marginBottom: 4 },
  statVal: { color: '#fff', fontWeight: '700', fontSize: 14 },
  heatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  heatCell: { width: 28, height: 28, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  heatToday: { borderWidth: 1, borderColor: '#fff' },
  heatDay: { color: '#fff', fontSize: 10 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#161622', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  modalItem: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  modalItemText: { color: '#fff', fontWeight: '600' },
  input: { backgroundColor: 'rgba(255,255,255,0.08)', color: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 18 },
})
