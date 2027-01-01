import AsyncStorage from '@react-native-async-storage/async-storage'
import { todayKey } from '../constants'
import { hoursBetween, localDayKey } from '../constants/fasting'
import { loadDailyHabitPlan } from './dailyHabits'
import { loadWeightDayPlan, loadWeightGoal } from './weightGoal'

export const COMPLETION_NOTICE_KEY = 'clarity-daily-complete-notice'

function fastCompletedToday(fasting) {
  if (fasting?.active) {
    const hours = hoursBetween(fasting.active.startedAt, Date.now())
    if (hours >= (fasting.active.goalHours || 0)) return true
  }
  const today = localDayKey()
  return (fasting?.history || []).some((item) => {
    if (!item?.endedAt || !item.metGoal) return false
    return localDayKey(new Date(item.endedAt)) === today
  })
}

export async function evaluateDailyCompletion({ data, fasting } = {}) {
  const habitPlan = await loadDailyHabitPlan()
  const weightPlan = await loadWeightDayPlan()
  const weightGoal = await loadWeightGoal()
  const planned = habitPlan?.habits || []
  const checked = data?.todayHabits || []
  const completedHabits = planned.filter((habit) => checked.includes(habit.id))
  const habitsDone = planned.length > 0 && completedHabits.length === planned.length
  const fastRelevant = !!(weightGoal || weightPlan || fasting?.active || fastCompletedToday(fasting))
  const fastDone = !fastRelevant || fastCompletedToday(fasting)
  const dailyDone = habitsDone && fastDone

  return {
    date: todayKey(),
    habitsDone,
    fastDone,
    dailyDone,
    planned,
    completedHabits,
    checked,
    weightGoal,
    weightPlan,
    fastingGoalHours: fasting?.active?.goalHours || fasting?.goalHours || weightPlan?.fastHours || null,
  }
}

export function nextDayNudge(status) {
  const ids = (status?.completedHabits || []).map((habit) => habit.id)
  const lines = [
    'Today’s daily goal is completed.',
    'For tomorrow, do another steady day.',
  ]

  if (ids.includes('exercise')) {
    lines.push('You finished movement today, so tomorrow add a little more walking or steps if that felt comfortable.')
  } else {
    lines.push('Tomorrow, keep a short walk on the list so movement stays in the day.')
  }

  if (ids.includes('hydration')) {
    lines.push('You hit water today. Tomorrow keep a bottle nearby and take another glass with meals.')
  } else {
    lines.push('Tomorrow, make water one of the first checks.')
  }

  if (ids.includes('nutrition')) {
    lines.push('Keep tomorrow’s meals simple: protein, plants, and stop when comfortably full.')
  }

  if (ids.includes('sleep')) {
    lines.push('Protect bedtime again tomorrow so the next day starts steadier.')
  }

  if (status?.fastDone && status?.fastingGoalHours) {
    lines.push(`If fasting still suits you, use a similar ${status.fastingGoalHours}h window tomorrow, still in the 12–18h range unless you customize.`)
  }

  if (status?.weightGoal) {
    lines.push(`Each finished day is one more step closer to ${status.weightGoal.label}. That is encouragement, not a promise.`)
  }

  lines.push('This is general wellness coaching, not medical advice.')
  return lines.join(' ')
}

export async function loadCompletionNoticeDate() {
  try {
    return await AsyncStorage.getItem(COMPLETION_NOTICE_KEY)
  } catch (e) {
    return null
  }
}

export async function saveCompletionNoticeDate(date = todayKey()) {
  await AsyncStorage.setItem(COMPLETION_NOTICE_KEY, date)
}
