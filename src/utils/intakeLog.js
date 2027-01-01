import AsyncStorage from '@react-native-async-storage/async-storage'
import { localDayKey } from '../constants'

export const INTAKE_STORAGE_KEY = 'clarity-intake-v1'
export const WATER_GOAL_ML = 2000

function emptyDay(date = localDayKey()) {
  return { date, waterMl: 0, meals: [] }
}

export async function loadIntakeLog() {
  try {
    const raw = await AsyncStorage.getItem(INTAKE_STORAGE_KEY)
    const saved = raw ? JSON.parse(raw) : null
    if (!saved || saved.date !== localDayKey()) return emptyDay()
    return {
      date: saved.date,
      waterMl: Number(saved.waterMl) || 0,
      meals: Array.isArray(saved.meals) ? saved.meals : [],
    }
  } catch (_e) {
    return emptyDay()
  }
}

async function saveIntakeLog(log) {
  await AsyncStorage.setItem(INTAKE_STORAGE_KEY, JSON.stringify(log))
  return log
}

export function fastingWindowNote(fasting) {
  if (fasting?.active) {
    const hours = fasting.active.goalHours || fasting.goalHours || 14
    return `Fasting window is open for a ${hours}h fast. Water is fine. Log meals after the fast ends.`
  }
  const hour = fasting?.plannedStartHour
  if (Number.isFinite(hour)) {
    const minute = String(fasting?.plannedStartMinute || 0).padStart(2, '0')
    return `Eating window is open until the planned fast start at ${hour}:${minute}. Log water and meals now.`
  }
  return 'No fast is active. Log water and meals for today.'
}

export async function addWater(ml = 250) {
  const log = await loadIntakeLog()
  const next = { ...log, waterMl: Math.max(0, (log.waterMl || 0) + ml) }
  return saveIntakeLog(next)
}

export async function addMeal(kind, fasting) {
  const log = await loadIntakeLog()
  const meal = {
    id: `${Date.now()}`,
    kind,
    at: Date.now(),
    duringFast: !!fasting?.active,
  }
  return saveIntakeLog({ ...log, meals: [...(log.meals || []), meal] })
}
