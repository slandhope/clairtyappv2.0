import { Feather } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import * as Haptics from 'expo-haptics'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { API_URL, HABITS, calcScore } from '../constants'
import {
  EXTENDED_DISCLAIMER,
  LENGTH_HINTS,
  LONGER_LENGTHS,
  MEDICAL_DISCLAIMER,
  STANDARD_LENGTHS,
  coachingForElapsed,
  formatHoursLabel,
  formatTime,
} from '../constants/fasting'
import { useTheme } from '../hooks/useTheme'
import {
  fastingCoachContext,
  localCoachReply,
  ensureTodayFastPlan,
  takeCoachIntent,
} from '../utils/fastingCoach'
import { CLAUDE_UNREACHABLE, COACH_CHAT_TIMEOUT_MS, coachChat } from '../utils/coachApi'
import WallpaperScreen from '../components/WallpaperScreen'
import {
  FOCUS_OPTIONS,
  HABIT_DISCLAIMER,
  applyFocusAndPlan,
  ensureTodayHabitPlan,
  isFocusRequest,
  loadFocusGoal,
  summarizePlan,
} from '../utils/dailyHabits'
import {
  WEIGHT_DISCLAIMER,
  applyWeightGoal,
  ensureTodayWeightPlan,
  isWeightGoalRequest,
  loadWeightGoal,
  summarizeWeightPlan,
} from '../utils/weightGoal'
import {
  evaluateDailyCompletion,
  loadCompletionNoticeDate,
  coachNextDayNudge,
  saveCompletionNoticeDate,
} from '../utils/dailyCompletion'
import {
  GOAL_DISCLAIMER,
  applyLifestyleGoal,
  ensureTodayLifestylePlan,
  isLifestyleGoalRequest,
  loadLifestyleGoal,
  summarizeGoalPlan,
} from '../utils/goalCoach'


const QUICK_PROMPTS = [
  'Why is sleep so important for focus?',
  "I'm feeling foggy — what should I do?",
  'Explain the science behind my streak',
]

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

async function chatWithTimeout(body, ms = COACH_CHAT_TIMEOUT_MS) {
  const reply = await coachChat({
    system: body.system,
    messages: body.messages,
    timeoutMs: ms,
  })
  return { content: [{ text: reply }] }
}

function GlassBox({ children, style, borderRadius = 20 }) {
  return (
    <View style={[{ borderRadius, overflow: 'hidden', backgroundColor: 'rgba(18,18,28,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }, style]}>
      {children}
    </View>
  )
}

export default function CoachScreen({ data, fasting, wallpaper }) {
  const { accent } = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [generatingInsight, setGeneratingInsight] = useState(false)
  const [generatingGoals, setGeneratingGoals] = useState(false)
  const [isKeyboardVisible, setKeyboardVisible] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [showPlan, setShowPlan] = useState(true)
  const [customizing, setCustomizing] = useState(false)
  const [customHours, setCustomHours] = useState(14)
  const [fastPlan, setFastPlan] = useState(null)
  const [startMode, setStartMode] = useState('later')
  const [planHour, setPlanHour] = useState(() => new Date().getHours())
  const [planMinute, setPlanMinute] = useState(() => new Date().getMinutes())
  const [aiWhy, setAiWhy] = useState('')
  const [planSource, setPlanSource] = useState('local')
  const [showLonger, setShowLonger] = useState(false)
  const [focusGoal, setFocusGoal] = useState(null)
  const [habitPlan, setHabitPlan] = useState(null)
  const [settingFocus, setSettingFocus] = useState(false)
  const [weightPlan, setWeightPlan] = useState(null)
  const [completionNote, setCompletionNote] = useState('')
  const [goalPlan, setGoalPlan] = useState(null)
  const scrollRef = useRef(null)
  const localPlan = fastPlan || {
    hours: 14,
    summary: 'Fallback fast: 14 hours.',
    why: `${CLAUDE_UNREACHABLE} Using a 14-hour fallback window until Claude is reachable.`,
    startHint: 'Start after your last meal, or use “I already started” if the window is already underway.',
    source: 'fallback',
  }
  const fastingRef = useRef(fasting)
  const planRef = useRef(localPlan)
  fastingRef.current = fasting
  planRef.current = localPlan
  const active = fasting?.active
  const elapsedMs = active ? Math.max(0, now - active.startedAt) : 0
  const live = active ? coachingForElapsed(elapsedMs, active.goalHours) : null

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardWillShow', () => setKeyboardVisible(true))
    const hideSubscription = Keyboard.addListener('keyboardWillHide', () => setKeyboardVisible(false))
    const tick = setInterval(() => setNow(Date.now()), 30000)
    return () => {
      showSubscription.remove()
      hideSubscription.remove()
      clearInterval(tick)
    }
  }, [])

  const enrichPlanFromCoach = useCallback(async () => {
    setAiWhy('')
    setPlanSource('fallback')
    try {
      const plan = await ensureTodayFastPlan({ fasting: fastingRef.current, data, tryApi: true, force: true })
      setFastPlan(plan)
      setCustomHours(plan.hours)
      setAiWhy(plan.why || plan.explanation)
      setPlanSource(plan.source)
    } catch (e) {
      setPlanSource('fallback')
      setAiWhy(`${CLAUDE_UNREACHABLE} Using a 14-hour fallback window until Claude is reachable.`)
    }
  }, [data])

  useFocusEffect(
    useCallback(() => {
      let cancelled = false
      ;(async () => {
        const intent = await takeCoachIntent()
        if (cancelled) return
        const currentFasting = fastingRef.current
        if (!intent) return
        if (Number.isFinite(currentFasting?.plannedStartHour)) setPlanHour(currentFasting.plannedStartHour)
        if (Number.isFinite(currentFasting?.plannedStartMinute)) setPlanMinute(currentFasting.plannedStartMinute)
        setCustomHours(planRef.current.hours)
        setShowPlan(true)
        setCustomizing(false)
        if (intent === 'fast-plan' && !currentFasting?.active) {
          await enrichPlanFromCoach()
        }
        if (intent === 'fast-guidance' && currentFasting?.active) {
          const hourCopy = coachingForElapsed(Date.now() - currentFasting.active.startedAt, currentFasting.active.goalHours)
          let content = `${CLAUDE_UNREACHABLE} You are in hour ${hourCopy.hourNow}. ${hourCopy.stageBody} ${MEDICAL_DISCLAIMER}`
          try {
            content = await coachChat({
              system: `${fastingCoachContext({ fasting: currentFasting, data })}\n\nExplain what to do in this fasting hour. Keep it practical.`,
              messages: [{ role: 'user', content: `What should I do in hour ${hourCopy.hourNow} of my ${currentFasting.active.goalHours}h fast?` }],
            })
          } catch (e) { }
          setMessages((prev) => {
            if (prev.some((msg) => msg.role === 'assistant' && (msg.content.startsWith('This hour:') || msg.content.startsWith(CLAUDE_UNREACHABLE)))) return prev
            return [...prev, { role: 'assistant', content }]
          })
        }
      })()
      return () => { cancelled = true }
    }, [enrichPlanFromCoach])
  )

  const TAB_BAR_HEIGHT = 65 + insets.bottom

  const getDate = () => new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })
  const getGreeting = () => {
    const hour = new Date().getHours()
    if(hour < 12) return 'Good morning'
    if(hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const buildSystemPrompt = () => {
    const todayHabits = data?.todayHabits || []
    const todayScore = calcScore(todayHabits)
    const streak = data?.streak || 0
    const history = data?.history || {}

    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = d.toISOString().split('T')[0]
      const habits = history[key] || []
      return { date: key, habits, score: calcScore(habits) }
    })

    const avgScore = Math.round(last7.reduce((a, b) => a + b.score, 0) / 7)
    const missedHabits = HABITS.filter(h => !todayHabits.includes(h.id)).map(h => h.label)
    const completedHabits = HABITS.filter(h => todayHabits.includes(h.id)).map(h => h.label)

    const habitFrequency = {}
    HABITS.forEach(h => {
      const count = last7.filter(d => d.habits.includes(h.id)).length
      habitFrequency[h.label] = count
    })

    const weakHabits = Object.entries(habitFrequency)
      .filter(([_, count]) => count <= 2)
      .map(([label]) => label)

    const strongHabits = Object.entries(habitFrequency)
      .filter(([_, count]) => count >= 5)
      .map(([label]) => label)

    return `You are Clarity Coach — a personal AI wellness coach with access to the user's real health data.

Use the saved personal profile (age, sex, height, weight, activity) when it is present. Do not invent missing profile fields.

USER DATA:
- Current streak: ${streak} days
- Today's clarity score: ${todayScore}/100
- 7-day average score: ${avgScore}/100
- Today's completed habits: ${completedHabits.join(', ') || 'none yet'}
- Today's missed habits: ${missedHabits.join(', ') || 'all done!'}

HABIT PATTERNS (last 7 days):
${Object.entries(habitFrequency).map(([h, c]) => '- ' + h + ': ' + c + '/7 days').join('\n')}

WEAK HABITS (needs improvement): ${weakHabits.join(', ') || 'none'}
STRONG HABITS (keep it up): ${strongHabits.join(', ') || 'still building'}

${fastingCoachContext({ fasting, data })}

YOUR ROLE:
1. Give personalized advice based on THEIR actual data above
2. When asked to generate goals, return ONLY raw JSON, no markdown, no backticks, no explanation. Use ONLY these exact habitIds: sleep, exercise, hydration, meditation, nutrition, breathwork, screens. Example:
{"goals":[{"habitId":"exercise","target":"30 min movement","tip":"Daily movement boosts energy"},{"habitId":"hydration","target":"2.5L water","tip":"Stay hydrated for focus"}],"newHabit":{"id":"gratitude","label":"5 min gratitude","emoji":"🙏","tip":"Gratitude increases positivity by 15%"}}
3. Proactively notice patterns
4. Be science-grounded, never preachy, max 150 words unless generating goals
5. Fasting guidance is general wellness information, never medical advice. Default fast recommendations stay between 12 and 18 hours unless the user explicitly chooses longer.
6. Today's Home habits should follow the user's stated focus plus recent habit history. Habit advice is general wellness information, never medical advice.
7. If the user wants to lose weight, set daily water, movement, food, and sleep habits plus a 12-18h fast unless they customize. Do not promise a timeline as medical fact.
8. For goals like a marathon, 5K, getting stronger, or sleeping better, give today’s practical steps and the next step. Keep training advice gradual. Do not tell anyone to run through pain.`
  }

  const refreshHabitPlan = useCallback(async () => {
    const goal = await loadFocusGoal()
    setFocusGoal(goal)
    const storedWeight = await loadWeightGoal()
    const storedLifestyle = await loadLifestyleGoal()
    if (storedLifestyle) {
      setGoalPlan(await ensureTodayLifestylePlan({ data, tryApi: true }))
    }
    if (storedWeight || goal?.id === 'weight') {
      const weight = await ensureTodayWeightPlan({ data, fasting, tryApi: true })
      setWeightPlan(weight)
      setHabitPlan(weight?.habitPlan || await ensureTodayHabitPlan({ data, focus: goal, tryApi: true }))
    } else if (storedLifestyle) {
      const lifestyle = await ensureTodayLifestylePlan({ data, tryApi: true })
      setHabitPlan(lifestyle?.habitPlan || await ensureTodayHabitPlan({ data, focus: goal, tryApi: true }))
    } else {
      setHabitPlan(await ensureTodayHabitPlan({ data, focus: goal, tryApi: true }))
    }
    const loadedFastPlan = await ensureTodayFastPlan({ fasting, data, tryApi: true })
    setFastPlan(loadedFastPlan)
    setCustomHours((current) => current || loadedFastPlan.hours)
    const status = await evaluateDailyCompletion({ data, fasting })
    if (status.dailyDone) {
      const note = await coachNextDayNudge(status, { tryApi: true })
      setCompletionNote(note)
      const noticed = await loadCompletionNoticeDate()
      if (noticed !== status.date) {
        await saveCompletionNoticeDate(status.date)
        setMessages((prev) => {
          if (prev.some((msg) => msg.role === 'assistant' && msg.content.includes('Today’s daily goal is completed.'))) return prev
          return [...prev, { role: 'assistant', content: note }]
        })
      }
    } else {
      setCompletionNote('')
    }
  }, [data, fasting])

  useFocusEffect(
    useCallback(() => {
      refreshHabitPlan()
    }, [refreshHabitPlan])
  )

  const setTodayFocus = async (focusInput) => {
    setSettingFocus(true)
    try {
      const plan = await applyFocusAndPlan(focusInput, data, { tryApi: true })
      setFocusGoal(plan.focus)
      setHabitPlan(plan)
      setMessages((prev) => [...prev, { role: 'assistant', content: summarizePlan(plan) }])
    } catch (e) {
      const plan = await applyFocusAndPlan(focusInput, data, { tryApi: false })
      setFocusGoal(plan.focus)
      setHabitPlan(plan)
      setMessages((prev) => [...prev, { role: 'assistant', content: summarizePlan(plan) }])
    }
    setSettingFocus(false)
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100)
  }

  const sendMessage = async (text) => {
    const msg = text || input.trim()
    if(!msg) return
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setInput('')
    const newMessages = [...messages, { role: 'user', content: msg }]
    setMessages(newMessages)
    setLoading(true)
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100)

    if (isLifestyleGoalRequest(msg) && !isWeightGoalRequest(msg)) {
      setSettingFocus(true)
      try {
        const plan = await applyLifestyleGoal(msg, { data, tryApi: true })
        setGoalPlan(plan)
        setFocusGoal(plan?.habitPlan?.focus || plan?.goal)
        setHabitPlan(plan?.habitPlan || null)
        setMessages((prev) => [...prev, { role: 'assistant', content: summarizeGoalPlan(plan) }])
      } catch (e) {
        const plan = await applyLifestyleGoal(msg, { data, tryApi: false })
        setGoalPlan(plan)
        setHabitPlan(plan?.habitPlan || null)
        setMessages((prev) => [...prev, { role: 'assistant', content: summarizeGoalPlan(plan) }])
      }
      setSettingFocus(false)
      setLoading(false)
      return
    }

    if (isWeightGoalRequest(msg)) {
      setSettingFocus(true)
      try {
        const plan = await applyWeightGoal(msg, { data, fasting, tryApi: true })
        setWeightPlan(plan)
        setFocusGoal(plan?.habitPlan?.focus || { id: 'weight', label: plan?.goal?.label })
        setHabitPlan(plan?.habitPlan || null)
        setMessages((prev) => [...prev, { role: 'assistant', content: summarizeWeightPlan(plan) }])
      } catch (e) {
        const plan = await applyWeightGoal(msg, { data, fasting, tryApi: false })
        setWeightPlan(plan)
        setHabitPlan(plan?.habitPlan || null)
        setMessages((prev) => [...prev, { role: 'assistant', content: summarizeWeightPlan(plan) }])
      }
      setSettingFocus(false)
      setLoading(false)
      return
    }

    if (isFocusRequest(msg)) {
      await setTodayFocus(msg)
      setLoading(false)
      return
    }

    try {
      const userId = await AsyncStorage.getItem('user-id')
      console.log("Coach is using ID:", userId);
      console.log("Fetching from:", API_URL + '/api/chat');
      const json = await chatWithTimeout({
        system: buildSystemPrompt(),
        messages: newMessages.slice(-6),
        userId: userId
      })
      const reply = json.content?.[0]?.text
      if (!reply) throw new Error('empty claude reply')
      setMessages(prev => [...prev, { role: 'assistant', content: reply }])
    } catch(e) {
      setMessages(prev => [...prev, { role: 'assistant', content: localCoachReply(msg, { fasting, data }) }])
    }
    setLoading(false)
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100)
  }

  const generateInsight = async () => {
    setGeneratingInsight(true)
    await sendMessage('Analyze my habit data and give me a personalized weekly insight. What patterns do you see and what should I focus on?')
    setGeneratingInsight(false)
  }

  const generateDailyGoals = async () => {
    setGeneratingGoals(true)
    const goal = focusGoal || await loadFocusGoal()
    const plan = await ensureTodayHabitPlan({
      data,
      focus: goal,
      force: true,
      tryApi: true,
    })
    setHabitPlan(plan)
    setMessages(prev => [...prev, { role: 'assistant', content: summarizePlan(plan) + ' Check your Home screen to see them.' }])
    setGeneratingGoals(false)
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100)
  }

  const plannedStart = useMemo(() => {
    const d = new Date(now)
    d.setHours(planHour, planMinute, 0, 0)
    if (d.getTime() < now - 60 * 1000) d.setDate(d.getDate() + 1)
    return d.getTime()
  }, [now, planHour, planMinute])

  const applyPlan = async (hours, { startNow = false } = {}) => {
    if (!fasting?.setGoalHours) return
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    const chosen = Number(hours) || localPlan.hours
    if (chosen > 18) fasting.setShowLonger(true)
    fasting.setGoalHours(chosen)
    fasting.setPlannedStart(planHour, planMinute)
    if (startNow && !fasting.active) {
      fasting.startFast(Date.now(), 'coach', chosen)
    }
    setCustomizing(false)
    navigation.navigate('Fast')
  }

  const prompts = active
    ? [`What should I do in hour ${live.hourNow}?`, 'I feel hungry — what should I do?', 'I want to drink more water today']
    : ['I am running for a marathon, what should I do?', 'I want to run a 5k', 'I want to get stronger', 'I want to lose 10 kg']

  const customizeLengths = (showLonger || fasting?.showLonger)
    ? STANDARD_LENGTHS.concat(LONGER_LENGTHS)
    : STANDARD_LENGTHS

  return (
    <WallpaperScreen wallpaper={wallpaper}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          {/* header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.dateText, { color: accent.primary }]}>{getDate()}</Text>
              <Text style={styles.greeting}>{getGreeting()}, ✨</Text>
            </View>
            <GlassBox style={styles.profilePill} borderRadius={30}>
              <View style={styles.profilePillInner}>
                <View style={styles.avatarCircle}>
                  <Feather name='user' size={14} color='#fff' />
                </View>
                <Text style={styles.profileName}>G'day</Text>
                <Feather name='edit-2' size={13} color='rgba(255,255,255,0.7)' />
              </View>
            </GlassBox>
          </View>

          <View style={styles.divider} />

          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps='handled'
          >
            {/* coach identity */}
            <View style={styles.coachRow}>
              <LinearGradient colors={accent.gradient} style={styles.coachAvatar}>
                <Text style={styles.coachAvatarIcon}>✦</Text>
              </LinearGradient>
              <View>
                <Text style={styles.coachName}>Clarity Coach</Text>
                <Text style={styles.coachSub}>Science-grounded, never preachy</Text>
              </View>
            </View>

            {showPlan && (
              <View style={styles.insightWrap}>
                <GlassBox style={styles.planCard} borderRadius={16}>
                  {active && live ? (
                    <>
                      <Text style={styles.insightLabel}>FASTING NOW · HOUR {live.hourNow}</Text>
                      <Text style={styles.planTitle}>{live.stageTitle}</Text>
                      <Text style={styles.planBody}>{live.stageBody}</Text>
                      <Text style={styles.planMuted}>
                        {live.goalReached
                          ? `Your ${active.goalHours}h goal is reached. End when you feel ready.`
                          : `${formatHoursLabel(live.remainingHours)} left to your ${active.goalHours}h goal.`}
                      </Text>
                      <Text style={styles.planMuted}>Sip water, keep movement easy if energy dips, and stop if you feel faint, confused, or unwell.</Text>
                      <TouchableOpacity onPress={() => sendMessage(`What should I do in hour ${live.hourNow} of my fast?`)} style={styles.planBtn}>
                        <Text style={styles.insightCta}>Ask Coach about this hour →</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <Text style={styles.insightLabel}>FASTING PLAN</Text>
                      <Text style={styles.planTitle}>{localPlan.summary}</Text>
                      <Text style={styles.planBody}>{aiWhy || localPlan.why}</Text>
                      <Text style={styles.planMuted}>
                        {planSource === 'claude'
                          ? 'Claude wrote this fasting plan from your habits and history. The starting length stays in the 12–18 hour range unless you customize longer.'
                          : `${CLAUDE_UNREACHABLE} You can still accept or customize the 14-hour fallback.`}
                      </Text>
                      <Text style={styles.planMuted}>{localPlan.startHint} If you start at {formatTime(plannedStart)}, a {customizing ? customHours : localPlan.hours}h fast ends around {formatTime(plannedStart + (customizing ? customHours : localPlan.hours) * 36e5)}.</Text>
                      {!customizing ? (
                        <View style={styles.planActions}>
                          <TouchableOpacity style={[styles.planPrimary, { backgroundColor: accent.primary }]} onPress={() => applyPlan(localPlan.hours, { startNow: startMode === 'now' })}>
                            <Text style={styles.planPrimaryText}>Accept {localPlan.hours}h</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.planSecondary} onPress={() => { setCustomizing(true); setCustomHours(localPlan.hours) }}>
                            <Text style={styles.planSecondaryText}>Customize length or start</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.planMuted}>Choose a length. Coach will not auto-pick anything over 18 hours.</Text>
                          <View style={styles.chipWrap}>
                            {customizeLengths.map((hours) => (
                              <TouchableOpacity
                                key={hours}
                                onPress={() => setCustomHours(hours)}
                                style={[styles.chip, customHours === hours && { borderColor: accent.primary, backgroundColor: 'rgba(255,255,255,0.12)' }]}
                              >
                                <Text style={styles.chipText}>{hours}h</Text>
                                <Text style={styles.chipHint}>{LENGTH_HINTS[hours]}</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                          {customHours > 18 && (
                            <Text style={styles.planMuted}>{customHours > 24 ? EXTENDED_DISCLAIMER : 'You chose a longer daily window. Stay hydrated and end early if you feel unwell.'}</Text>
                          )}
                          {!(showLonger || fasting?.showLonger) && (
                            <TouchableOpacity onPress={() => setShowLonger(true)}>
                              <Text style={[styles.planLink, { color: accent.primary }]}>Choose a longer fast</Text>
                            </TouchableOpacity>
                          )}
                          <View style={styles.planActions}>
                            <TouchableOpacity style={[styles.modeBtn, startMode === 'now' && styles.modeBtnOn]} onPress={() => setStartMode('now')}>
                              <Text style={styles.chipText}>Start now</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.modeBtn, startMode === 'later' && styles.modeBtnOn]} onPress={() => setStartMode('later')}>
                              <Text style={styles.chipText}>Set a start time</Text>
                            </TouchableOpacity>
                          </View>
                          {startMode === 'later' && (
                            <View style={styles.planRow}>
                              <Stepper label='Hour' value={planHour} onChange={setPlanHour} min={0} max={23} />
                              <Stepper label='Min' value={planMinute} onChange={setPlanMinute} min={0} max={59} />
                            </View>
                          )}
                          <TouchableOpacity style={[styles.planPrimary, { backgroundColor: accent.primary, marginTop: 10 }]} onPress={() => applyPlan(customHours, { startNow: startMode === 'now' })}>
                            <Text style={styles.planPrimaryText}>
                              {startMode === 'now' ? `Start ${customHours}h fast` : `Save ${customHours}h plan`}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => setCustomizing(false)} style={{ marginTop: 8 }}>
                            <Text style={styles.planMuted}>Back to recommendation</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  )}
                  <Text style={[styles.planMuted, { marginTop: 10 }]}>{MEDICAL_DISCLAIMER}</Text>
                </GlassBox>
              </View>
            )}

            {completionNote ? (
              <View style={styles.insightWrap}>
                <GlassBox style={styles.planCard} borderRadius={16}>
                  <Text style={styles.insightLabel}>TODAY’S DAILY GOAL</Text>
                  <Text style={styles.planTitle}>Completed</Text>
                  <Text style={styles.planBody}>{completionNote}</Text>
                </GlassBox>
              </View>
            ) : null}

            {goalPlan?.goal ? (
              <View style={styles.insightWrap}>
                <GlassBox style={styles.planCard} borderRadius={16}>
                  <Text style={styles.insightLabel}>GOAL · TODAY</Text>
                  <Text style={styles.planTitle}>{goalPlan.goal.label}</Text>
                  <Text style={styles.planBody}>{goalPlan.todayDo}</Text>
                  {(goalPlan.todayActions || []).map((line) => (
                    <Text key={line} style={styles.planBody}>• {line}</Text>
                  ))}
                  <Text style={styles.planMuted}>Next step: {goalPlan.nextStep}</Text>
                  <Text style={styles.planMuted}>{GOAL_DISCLAIMER}</Text>
                </GlassBox>
              </View>
            ) : null}

            {weightPlan?.goal ? (
              <View style={styles.insightWrap}>
                <GlassBox style={styles.planCard} borderRadius={16}>
                  <Text style={styles.insightLabel}>WEIGHT GOAL · TODAY</Text>
                  <Text style={styles.planTitle}>{weightPlan.goal.label}</Text>
                  {(weightPlan.todayActions || []).map((line) => (
                    <Text key={line} style={styles.planBody}>• {line}</Text>
                  ))}
                  {weightPlan.timeline?.label ? (
                    <Text style={styles.planTitle}>{weightPlan.timeline.label}</Text>
                  ) : null}
                  <Text style={styles.planMuted}>{weightPlan.paceNote}</Text>
                  <Text style={styles.planMuted}>{WEIGHT_DISCLAIMER}</Text>
                </GlassBox>
              </View>
            ) : null}

            <View style={styles.insightWrap}>
              <GlassBox style={styles.planCard} borderRadius={16}>
                <Text style={styles.insightLabel}>TODAY’S HOME HABITS</Text>
                <Text style={styles.planTitle}>What do you want to focus on?</Text>
                <Text style={styles.planBody}>
                  Tell Coach a goal such as drink water, sleep, walk, or less screens. Today’s Home list is built from that goal plus recent habit history, and it can change tomorrow. Yesterday’s checks stay in history.
                </Text>
                <View style={styles.chipWrap}>
                  {FOCUS_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option.id}
                      onPress={() => setTodayFocus(option)}
                      disabled={settingFocus}
                      style={[styles.chip, focusGoal?.id === option.id && { borderColor: accent.primary, backgroundColor: 'rgba(255,255,255,0.12)' }]}
                    >
                      <Text style={styles.chipText}>{option.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {habitPlan?.habits?.length ? (
                  <Text style={styles.planMuted}>
                    Today: {habitPlan.habits.map((habit) => habit.label).join(' · ')}
                  </Text>
                ) : null}
                <Text style={styles.planMuted}>{HABIT_DISCLAIMER}</Text>
              </GlassBox>
            </View>

            {/* action cards */}
            <View style={styles.insightWrap}>
              <GlassBox style={styles.insightCard} borderRadius={16}>
                <TouchableOpacity onPress={generateInsight} activeOpacity={0.8} style={styles.insightInner} disabled={generatingInsight}>
                  <Text style={styles.insightLabel}>✦  WEEKLY INSIGHT</Text>
                  {generatingInsight
                    ? <ActivityIndicator color='#fff' style={{ marginTop: 4 }} />
                    : <Text style={styles.insightCta}>Generate my insight →</Text>
                  }
                </TouchableOpacity>
              </GlassBox>

              <GlassBox style={[styles.insightCard, { marginTop: 10 }]} borderRadius={16}>
                <TouchableOpacity onPress={generateDailyGoals} activeOpacity={0.8} style={styles.insightInner} disabled={generatingGoals}>
                  <Text style={styles.insightLabel}>🎯  DAILY AI GOALS</Text>
                  {generatingGoals
                    ? <ActivityIndicator color='#fff' style={{ marginTop: 4 }} />
                    : <Text style={styles.insightCta}>Generate my goals for today →</Text>
                  }
                </TouchableOpacity>
              </GlassBox>
            </View>

            {/* empty state */}
            {messages.length === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>Ask me anything about your mental clarity.</Text>
                <View style={styles.quickPrompts}>
                  {prompts.map((p, i) => (
                    <TouchableOpacity key={i} onPress={() => sendMessage(p)} activeOpacity={0.8}>
                      <GlassBox style={styles.promptPill} borderRadius={30}>
                        <Text style={styles.promptText}>{p}</Text>
                      </GlassBox>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* messages */}
            <View style={styles.messages}>
              {messages.map((msg, i) => (
                <View key={i} style={[styles.msgRow, msg.role === 'user' ? styles.msgRowUser : styles.msgRowAssistant]}>
                  {msg.role === 'assistant' && (
                    <LinearGradient colors={accent.gradient} style={styles.msgAvatar}>
                      <Text style={{ fontSize: 10, color: '#fff' }}>✦</Text>
                    </LinearGradient>
                  )}
                  <GlassBox
                    style={[styles.msgBubble, msg.role === 'user' ? styles.msgBubbleUser : styles.msgBubbleAssistant]}
                    borderRadius={18}
                  >
                    <Text style={styles.msgText}>{msg.content}</Text>
                  </GlassBox>
                </View>
              ))}
              {loading && (
                <View style={[styles.msgRow, styles.msgRowAssistant]}>
                  <LinearGradient colors={accent.gradient} style={styles.msgAvatar}>
                    <Text style={{ fontSize: 10, color: '#fff' }}>✦</Text>
                  </LinearGradient>
                  <GlassBox style={styles.msgBubble} borderRadius={18}>
                    <ActivityIndicator color='#fff' size='small' />
                  </GlassBox>
                </View>
              )}
            </View>

            <View style={{ height: 20 }} />
          </ScrollView>

          {/* input bar */}
          <View style={[styles.inputContainer, { paddingBottom: isKeyboardVisible ? 12 : TAB_BAR_HEIGHT }]}>
            <GlassBox style={styles.inputBox} borderRadius={30}>
              <TextInput
                style={styles.input}
                placeholder='Ask your coach...'
                placeholderTextColor='rgba(255,255,255,0.4)'
                value={input}
                onChangeText={setInput}
                onSubmitEditing={() => sendMessage()}
                returnKeyType='send'
                blurOnSubmit={false}
              />
              <TouchableOpacity
                onPress={() => sendMessage()}
                style={[styles.sendBtn, { backgroundColor: accent.primary }]}
              >
                <Feather name='send' size={16} color='#fff' />
              </TouchableOpacity>
            </GlassBox>
          </View>

        </KeyboardAvoidingView>
      </SafeAreaView>
    </WallpaperScreen>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 20, paddingTop: 12, marginBottom: 12 },
  dateText: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginBottom: 2 },
  greeting: { fontSize: 24, fontWeight: '700', color: '#fff' },
  profilePill: { overflow: 'hidden' },
  profilePillInner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  avatarCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  profileName: { fontSize: 13, color: '#fff', fontWeight: '500' },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginHorizontal: 20, marginBottom: 16 },
  coachRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, marginBottom: 16 },
  coachAvatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  coachAvatarIcon: { fontSize: 20, color: '#fff' },
  coachName: { fontSize: 18, fontWeight: '700', color: '#fff' },
  coachSub: { fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  insightWrap: { paddingHorizontal: 20, marginBottom: 16 },
  insightCard: {},
  insightInner: { padding: 16 },
  planCard: { padding: 16 },
  planTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 8 },
  planBody: { fontSize: 14, color: 'rgba(255,255,255,0.88)', lineHeight: 21, marginBottom: 8 },
  planMuted: { fontSize: 12, color: 'rgba(255,255,255,0.6)', lineHeight: 18, marginBottom: 6 },
  planLink: { fontSize: 13, fontWeight: '700', marginVertical: 8 },
  planActions: { gap: 8, marginTop: 8 },
  planPrimary: { borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  planPrimaryText: { color: '#fff', fontWeight: '700' },
  planSecondary: { borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  planSecondaryText: { color: '#fff', fontWeight: '600' },
  planBtn: { marginTop: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', paddingVertical: 8, paddingHorizontal: 10, minWidth: 72 },
  chipText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  chipHint: { color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 2 },
  modeBtn: { borderRadius: 14, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  modeBtnOn: { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.4)' },
  planRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  stepper: { flex: 1 },
  stepperLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 11, marginBottom: 6 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 6 },
  stepBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { color: '#fff', fontSize: 18 },
  stepValue: { color: '#fff', fontSize: 18, fontWeight: '600' },
  insightLabel: { fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.6)', marginBottom: 6 },
  insightCta: { fontSize: 16, fontWeight: '600', color: '#fff' },
  messagesContent: { paddingHorizontal: 20, paddingBottom: 20 },
  emptyState: { alignItems: 'center', paddingTop: 20 },
  emptyText: { fontSize: 15, color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginBottom: 24 },
  quickPrompts: { width: '100%', gap: 12 },
  promptPill: { width: '100%' },
  promptText: { fontSize: 14, color: '#fff', padding: 16, textAlign: 'center' },
  messages: { gap: 12 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowAssistant: { justifyContent: 'flex-start' },
  msgAvatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  msgBubble: { maxWidth: '80%', padding: 12 },
  msgBubbleUser: {},
  msgBubbleAssistant: {},
  msgText: { fontSize: 14, color: '#fff', lineHeight: 20 },
  inputContainer: { paddingHorizontal: 16, paddingTop: 8 },
  inputBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  input: { flex: 1, fontSize: 15, color: '#fff', height: 40 },
  sendBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
})