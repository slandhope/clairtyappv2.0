import AsyncStorage from '@react-native-async-storage/async-storage'
import { calcScore } from '../constants'
import {
  MEDICAL_DISCLAIMER,
  coachingForElapsed,
  formatHoursLabel,
} from '../constants/fasting'

export const COACH_INTENT_KEY = 'clarity-coach-intent'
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
    summary: `Coach recommends a ${hours}-hour fast.`,
    why: reasons.join(' '),
    startHint: 'Start after your last meal, or use “I already started” if the window is already underway.',
    disclaimer: MEDICAL_DISCLAIMER,
    source: 'local',
  }
}

export function fastingCoachContext({ fasting, data } = {}) {
  const plan = recommendFastPlan({ fasting, data })
  const stats = recentFastStats(fasting?.history)
  const active = fasting?.active
  const elapsedMs = active ? Math.max(0, Date.now() - active.startedAt) : 0
  const live = active ? coachingForElapsed(elapsedMs, active.goalHours) : null

  return [
    'FASTING CONTEXT (on-device):',
    `- Current goal: ${fasting?.goalHours || 16} hours`,
    `- Active fast: ${active ? `yes, hour ${live.hourNow}, goal ${active.goalHours}h` : 'no'}`,
    active ? `- This hour: ${live.stageTitle}. ${live.stageBody}` : `- Suggested start: ${plan.hours}h. ${plan.why}`,
    `- Fasting streak: ${fasting?.streak || 0} days`,
    `- Recent saved fasts: ${stats.count}, average ${stats.avgHours.toFixed(1)}h, goals met ${stats.metGoal}`,
    `- Habit streak: ${data?.streak || 0} days`,
    `- ${MEDICAL_DISCLAIMER}`,
    '- Never recommend a fast longer than 18 hours unless the user explicitly asks to customize longer. Never present this as medical advice.',
  ].join('\n')
}

export function localCoachReply(question, { fasting, data } = {}) {
  const q = String(question || '').toLowerCase()
  const plan = recommendFastPlan({ fasting, data })
  const active = fasting?.active

  if (active) {
    const live = coachingForElapsed(Date.now() - active.startedAt, active.goalHours)
    return [
      `You are in hour ${live.hourNow} of a ${active.goalHours}-hour fast. ${live.stageTitle}.`,
      live.stageBody,
      live.goalReached
        ? 'Your goal is reached. End when you feel ready, and break the fast with a calm meal.'
        : `${formatHoursLabel(live.remainingHours)} remain to the goal.`,
      'Sip water, keep movement easy if energy dips, and stop if you feel faint, confused, or unwell.',
      MEDICAL_DISCLAIMER,
    ].join(' ')
  }

  if (q.includes('plan') || q.includes('how long') || q.includes('fast')) {
    return `${plan.summary} ${plan.why} ${plan.startHint} You can accept ${plan.hours} hours or customize the length. ${MEDICAL_DISCLAIMER}`
  }

  return `I can help with a fasting plan or what to do during a fast. ${plan.summary} ${plan.why} ${MEDICAL_DISCLAIMER}`
}

