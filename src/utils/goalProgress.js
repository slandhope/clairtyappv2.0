import AsyncStorage from '@react-native-async-storage/async-storage'
import { localDayKey } from '../constants'
import { loadCoachProfile, weightToKg } from './coachProfile'
import { loadLifestyleGoal } from './goalCoach'
import { kgForGoal, loadWeightGoal } from './weightGoal'

export const WEIGHT_LOG_KEY = 'clarity-weight-log-v1'
export const GOAL_START_KEY = 'clarity-goal-start-v1'

export async function loadWeightLog() {
  try {
    const raw = await AsyncStorage.getItem(WEIGHT_LOG_KEY)
    const rows = raw ? JSON.parse(raw) : []
    return Array.isArray(rows) ? rows : []
  } catch (_e) {
    return []
  }
}

export async function logWeightKg(kg) {
  const value = Number(kg)
  if (!Number.isFinite(value) || value <= 0) return loadWeightLog()
  const rows = await loadWeightLog()
  const date = localDayKey()
  const next = rows.filter((row) => row.date !== date).concat([{ date, kg: Math.round(value * 10) / 10 }])
  await AsyncStorage.setItem(WEIGHT_LOG_KEY, JSON.stringify(next.slice(-60)))
  return next
}

async function loadGoalStart() {
  try {
    const raw = await AsyncStorage.getItem(GOAL_START_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (_e) {
    return null
  }
}

export async function loadGoalProgress({ history = {}, steps = 0 } = {}) {
  const weightGoal = await loadWeightGoal()
  const lifestyle = await loadLifestyleGoal()
  const profile = await loadCoachProfile()
  const profileKg = weightToKg(profile)
  let start = await loadGoalStart()

  if (weightGoal && (!start || start.kind !== 'weight' || start.label !== weightGoal.label)) {
    start = {
      kind: 'weight',
      label: weightGoal.label,
      startDate: localDayKey(),
      startKg: profileKg,
      targetKg: profileKg != null ? Math.round((profileKg - kgForGoal(weightGoal)) * 10) / 10 : null,
    }
    await AsyncStorage.setItem(GOAL_START_KEY, JSON.stringify(start))
  } else if (!weightGoal && lifestyle && (!start || start.kind !== lifestyle.id)) {
    start = { kind: lifestyle.id, label: lifestyle.label, startDate: localDayKey() }
    await AsyncStorage.setItem(GOAL_START_KEY, JSON.stringify(start))
  }

  if (weightGoal) {
    const logs = await loadWeightLog()
    const currentKg = logs.length ? logs[logs.length - 1].kg : profileKg
    const startKg = start?.startKg ?? profileKg
    const targetKg = start?.targetKg
    const lost = startKg != null && currentKg != null ? Math.max(0, startKg - currentKg) : 0
    const goalKg = kgForGoal(weightGoal)
    const pct = goalKg > 0 ? Math.min(100, Math.round((lost / goalKg) * 100)) : 0
    const series = logs.length
      ? logs.slice(-7).map((row) => row.kg)
      : [startKg, currentKg].filter((value) => value != null)
    return {
      kind: 'weight',
      title: weightGoal.label,
      subtitle: currentKg != null && targetKg != null
        ? `${currentKg} kg now · target about ${targetKg} kg`
        : 'Add today’s weight to track progress. This is not medical advice.',
      pct,
      series: series.length >= 2 ? series : [...series, series[0] || 0],
      canLogWeight: true,
    }
  }

  if (lifestyle) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - (6 - i))
      return localDayKey(d)
    })
    const series = days.map((key) => ((history[key] || []).includes('exercise') ? 1 : 0))
    const done = series.reduce((sum, value) => sum + value, 0)
    return {
      kind: lifestyle.id,
      title: lifestyle.label,
      subtitle: `${done}/7 movement days this week · ${Number(steps) || 0} steps today`,
      pct: Math.round((done / 7) * 100),
      series: series.map((value) => value * 100),
      canLogWeight: false,
    }
  }

  return null
}
