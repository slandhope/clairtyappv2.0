import AsyncStorage from '@react-native-async-storage/async-storage'
import { todayKey } from '../constants'
import { hoursBetween, localDayKey } from '../constants/fasting'
import { loadDailyHabitPlan } from './dailyHabits'
import { loadWeightDayPlan, loadWeightGoal } from './weightGoal'
import { coachChat, unreachableMessage } from './coachApi'
import { loadLifestyleDayPlan } from './goalCoach'

export const COMPLETION_NOTICE_KEY = 'clarity-daily-complete-notice'
export const COMPLETION_NOTE_KEY = 'clarity-daily-complete-note'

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
  const labels = (status?.completedHabits || []).map((habit) => habit.label).join(', ') || 'today’s checked habits'
  return unreachableMessage(`Today’s daily goal is completed. Tomorrow, repeat what you finished: ${labels}.`)
}

export async function coachNextDayNudge(status, { tryApi = true } = {}) {
  const fallback = nextDayNudge(status)
  if (!status?.dailyDone) return ''
  try {
    const cached = await AsyncStorage.getItem(COMPLETION_NOTE_KEY)
    const parsed = cached ? JSON.parse(cached) : null
    if (parsed?.date === status.date && parsed?.text && (parsed.source === 'claude' || !tryApi)) {
      return parsed.text
    }
  } catch (e) { }

  if (!tryApi) return fallback

  try {
    const lifestyle = await loadLifestyleDayPlan()
    const reply = await coachChat({
      system: 'The user finished today’s daily goal. Write 3-5 sentences of next-day coaching from what they actually completed. Say today’s daily goal is completed. Keep fasting suggestions in 12-18 hours unless they customized longer. Do not tell them to run through pain.',
      messages: [{
        role: 'user',
        content: JSON.stringify({
          completedHabits: status.completedHabits,
          planned: status.planned,
          fastDone: status.fastDone,
          fastingGoalHours: status.fastingGoalHours,
          weightGoal: status.weightGoal,
          lifestyleGoal: lifestyle?.goal || null,
        }),
      }],
    })
    const text = `Today’s daily goal is completed. ${reply}`
    await AsyncStorage.setItem(COMPLETION_NOTE_KEY, JSON.stringify({ date: status.date, text, source: 'claude' }))
    return text
  } catch (e) {
    await AsyncStorage.setItem(COMPLETION_NOTE_KEY, JSON.stringify({ date: status.date, text: fallback, source: 'fallback' }))
    return fallback
  }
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
