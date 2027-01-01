import AsyncStorage from '@react-native-async-storage/async-storage'
import { calcScore, todayKey } from '../constants'
import {
  MEDICAL_DISCLAIMER,
  coachingForElapsed,
  formatHoursLabel,
} from '../constants/fasting'
import { askedForLongerFast, clampFastHours, coachChat, parseJsonReply, shouldReusePlan, unreachableMessage } from './coachApi'
import { loadWeightDayPlan } from './weightGoal'

export const COACH_INTENT_KEY = 'clarity-coach-intent'
export const FAST_DAY_PLAN_KEY = 'clarity-fast-day-plan'
export const SAFE_PLAN_HOURS = [12, 14, 16, 18]

export async function setCoachIntent(intent) {
  await AsyncStorage.setItem(COACH_INTENT_KEY, intent)
}

export async function takeCoachIntent() {
  const intent = await AsyncStorage.getItem(COACH_INTENT_KEY)
  if (intent) await AsyncStorage.removeItem(COACH_INTENT_KEY)
  return intent
}

function snapSafeHours(hours) {
  const n = Number(hours) || 14
  let best = SAFE_PLAN_HOURS[0]
  for (const option of SAFE_PLAN_HOURS) {
    if (Math.abs(option - n) < Math.abs(best - n)) best = option
  }
  return best
}

function recentFastStats(history = []) {
  const items = (history || []).filter((item) => item?.endedAt).slice(0, 7)
  if (!items.length) {
    return { count: 0, avgHours: 0, metGoal: 0, lastHours: 0 }
  }
  const total = items.reduce((sum, item) => sum + (item.hours || 0), 0)
  return {
    count: items.length,
    avgHours: total / items.length,
    metGoal: items.filter((item) => item.metGoal).length,
    lastHours: items[0]?.hours || 0,
  }
}

export function recommendFastPlan({ fasting, data } = {}) {
  const stats = recentFastStats(fasting?.history)
  const habitStreak = data?.streak || 0
  const todayScore = calcScore(data?.todayHabits || [])
  const fastStreak = fasting?.streak || 0
  const reasons = []
  let hours = 14

  if (!stats.count && habitStreak < 3) {
    hours = 12
    reasons.push('You do not have saved fasts yet, and your habit streak is still short, so a 12-hour overnight window is the gentlest start.')
  } else if (stats.count && stats.lastHours > 0 && stats.lastHours < 12) {
    hours = 12
    reasons.push(`Your last saved fast was ${formatHoursLabel(stats.lastHours)}, so repeating a 12-hour window is safer than jumping up.`)
  } else if (stats.metGoal >= 4 && stats.avgHours >= 16 && fastStreak >= 3 && todayScore >= 40) {
    hours = 18
    reasons.push('You have been finishing recent fasts, your fasting streak is underway, and today’s habits are in decent shape, so 18 hours is a reasonable next step.')
  } else if ((stats.avgHours >= 14 && stats.metGoal >= 2) || habitStreak >= 5 || fastStreak >= 2) {
    hours = 16
    reasons.push('Recent fasts or habit consistency support a classic 16-hour window without moving into a longer daily fast.')
  } else {
    hours = 14
    reasons.push('A 14-hour window is a steady middle ground while habits and fasting history are still building.')
  }

  if (todayScore < 25 && hours > 14) {
    hours = 14
    reasons.push('Today’s clarity score is still low, so the plan stays at 14 hours rather than stretching the window.')
  }

  hours = snapSafeHours(hours)

  return {
    hours,
    reasons,
    summary: `Fallback fast: ${hours} hours.`,
    why: unreachableMessage('Using a 14-hour fallback window until Claude is reachable.'),
    startHint: 'Start after your last meal, or use “I already started” if the window is already underway.',
    disclaimer: MEDICAL_DISCLAIMER,
    source: 'fallback',
  }
}

export async function loadTodayFastPlan() {
  try {
    const raw = await AsyncStorage.getItem(FAST_DAY_PLAN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

async function saveTodayFastPlan(plan) {
  await AsyncStorage.setItem(FAST_DAY_PLAN_KEY, JSON.stringify(plan))
  return plan
}

export async function ensureTodayFastPlan({ fasting, data, tryApi = true, force = false, askedText = '' } = {}) {
  const date = todayKey()
  const existing = await loadTodayFastPlan()
  if (shouldReusePlan(existing, { date, tryApi, force })) {
    return existing
  }

  const weightPlan = await loadWeightDayPlan()
  if (weightPlan?.date === date && weightPlan?.fastHours && (weightPlan.source === 'claude' || !tryApi)) {
    return saveTodayFastPlan({
      date,
      hours: weightPlan.fastHours,
      summary: `Coach recommends a ${weightPlan.fastHours}-hour fast.`,
      why: weightPlan.coachNote,
      explanation: weightPlan.coachNote,
      startHint: 'Start after your last meal, or use “I already started” if the window is already underway.',
      disclaimer: MEDICAL_DISCLAIMER,
      source: weightPlan.source === 'claude' ? 'claude' : 'fallback',
    })
  }

  let plan = {
    date,
    hours: 14,
    summary: 'Fallback fast: 14 hours.',
    why: unreachableMessage('Using a 14-hour fallback window until Claude is reachable.'),
    explanation: unreachableMessage('Using a 14-hour fallback window until Claude is reachable.'),
    startHint: 'Start after your last meal, or use “I already started” if the window is already underway.',
    disclaimer: MEDICAL_DISCLAIMER,
    source: 'fallback',
  }

  if (tryApi) {
    try {
      const reply = await coachChat({
        system: 'Decide today’s fasting window and explain it. Return ONLY raw JSON, no markdown. Default hours must be 12-18 unless the user asked longer. Example: {"hours":16,"explanation":"...","whatToDo":"..."}',
        messages: [{
          role: 'user',
          content: `Habit streak: ${data?.streak || 0}. Today’s habits: ${JSON.stringify(data?.todayHabits || [])}. Fast history: ${JSON.stringify((fasting?.history || []).slice(0, 7))}. Current goal hours: ${fasting?.goalHours || 'none'}. Active fast: ${fasting?.active ? 'yes' : 'no'}. User text: ${askedText || 'none'}.`,
        }],
      })
      const parsed = parseJsonReply(reply)
      const askedLonger = askedForLongerFast(askedText) || !!fasting?.showLonger
      const hours = clampFastHours(parsed.hours, { askedLonger })
      plan = {
        ...plan,
        hours,
        summary: `Coach recommends a ${hours}-hour fast.`,
        why: parsed.explanation || reply,
        explanation: parsed.explanation || reply,
        whatToDo: parsed.whatToDo || '',
        source: 'claude',
      }
    } catch (e) {
      plan = { ...plan, source: 'fallback' }
    }
  }

  return saveTodayFastPlan(plan)
}

export function fastingCoachContext({ fasting, data } = {}) {
  const stats = recentFastStats(fasting?.history)
  const active = fasting?.active
  const elapsedMs = active ? Math.max(0, Date.now() - active.startedAt) : 0
  const live = active ? coachingForElapsed(elapsedMs, active.goalHours) : null

  return [
    'FASTING CONTEXT (on-device):',
    `- Current goal: ${fasting?.goalHours || 16} hours`,
    `- Active fast: ${active ? `yes, hour ${live.hourNow}, goal ${active.goalHours}h` : 'no'}`,
    active ? `- This hour: ${live.stageTitle}. ${live.stageBody}` : `- No active fast. Decide a 12-18h window unless the user asked longer.`,
    `- Fasting streak: ${fasting?.streak || 0} days`,
    `- Recent saved fasts: ${stats.count}, average ${stats.avgHours.toFixed(1)}h, goals met ${stats.metGoal}`,
    `- Habit streak: ${data?.streak || 0} days`,
    `- ${MEDICAL_DISCLAIMER}`,
    '- Never recommend a fast longer than 18 hours unless the user explicitly asks to customize longer. Never present this as medical advice.',
  ].join('\n')
}

export function localCoachReply(question, { fasting } = {}) {
  const active = fasting?.active
  if (active) {
    const live = coachingForElapsed(Date.now() - active.startedAt, active.goalHours)
    return unreachableMessage(`You are in hour ${live.hourNow} of a ${active.goalHours}-hour fast. ${live.stageBody} Sip water and stop if you feel faint, confused, or unwell.`)
  }
  return unreachableMessage('Ask again when the server is reachable. You can still start or customize a 12–18 hour fast on the Fast tab.')
}

