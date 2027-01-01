import AsyncStorage from '@react-native-async-storage/async-storage'
import { todayKey } from '../constants'
import { MEDICAL_DISCLAIMER } from '../constants/fasting'
import { apiCall } from './api'
import { applyFocusAndPlan, ensureTodayHabitPlan, saveFocusGoal } from './dailyHabits'
import { recommendFastPlan } from './fastingCoach'

export const WEIGHT_GOAL_KEY = 'clarity-weight-goal'
export const WEIGHT_DAY_PLAN_KEY = 'clarity-weight-day-plan'

export const WEIGHT_DISCLAIMER =
  'This is general wellness information, not medical advice. It is not a promised timeline, diagnosis, or treatment plan. Talk with a clinician before changing eating, fasting, or exercise, especially if you have a health condition.'

const UNIT_ALIASES = {
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
}

export function parseWeightGoal(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  const q = raw.toLowerCase()
  if (!/(lose|losing|drop|shed|cut|weight)/.test(q)) return null
  const match = q.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilos?|kilograms?|lbs?|pounds?)\b/)
  if (!match) return null
  const amount = Number(match[1])
  const unit = UNIT_ALIASES[match[2]]
  if (!Number.isFinite(amount) || amount <= 0 || !unit) return null
  const kgApprox = unit === 'lb' ? amount * 0.453592 : amount
  return {
    amount,
    unit,
    kgApprox,
    label: `Lose ${amount} ${unit === 'kg' ? 'kg' : 'pounds'}`,
    raw,
  }
}

export function isWeightGoalRequest(text) {
  const q = String(text || '').trim().toLowerCase()
  if (!q) return false
  if (/^(why|what|how|explain)\b/.test(q)) return false
  return !!parseWeightGoal(q)
}

export function kgForGoal(goal) {
  if (!goal) return 0
  if (Number.isFinite(goal.kgApprox) && goal.kgApprox > 0) return goal.kgApprox
  return goal.unit === 'lb' ? Number(goal.amount) * 0.453592 : Number(goal.amount) || 0
}

export function timelineRange(goal) {
  const kg = kgForGoal(goal)
  if (!kg) return null
  const minWeeks = Math.max(1, Math.round(kg / 0.5))
  const maxWeeks = Math.max(minWeeks, Math.round(kg / 0.25))
  const amountLabel = `${goal.amount} ${goal.unit === 'kg' ? 'kg' : 'pounds'}`
  const converted = goal.unit === 'lb'
    ? `${amountLabel} is about ${kg.toFixed(1)} kg. `
    : ''
  return {
    kg,
    minWeeks,
    maxWeeks,
    label: `Rough range: about ${minWeeks}–${maxWeeks} weeks`,
    note: `${converted}Rough range: about ${minWeeks}–${maxWeeks} weeks at 0.25–0.5 kg/week. This is a rough range, not a promise, and not medical advice.`,
  }
}

export function steadyPaceNote(goal) {
  if (!goal) return ''
  const amountLabel = `${goal.amount} ${goal.unit === 'kg' ? 'kg' : 'pounds'}`
  const range = timelineRange(goal)
  return `A steady pace for many people is around 0.25–0.5 kg (about 0.5–1 lb) a week, but bodies vary. Treat ${amountLabel} as a long, gradual aim rather than a deadline. ${range?.note || ''} ${WEIGHT_DISCLAIMER}`
}

export function withWeightTimeline(plan) {
  if (!plan?.goal) return plan
  const range = timelineRange(plan.goal)
  return {
    ...plan,
    timeline: range,
    paceNote: steadyPaceNote(plan.goal),
  }
}

function todayActions(habitPlan, fastHours, activeFast) {
  const habitLines = (habitPlan?.habits || []).slice(0, 4).map((habit) => habit.label)
  const fastLine = activeFast
    ? `Keep going with today’s ${activeFast.goalHours}h fast, and stop if you feel unwell.`
    : `If it suits you, use a ${fastHours}h fasting window today. You can customize the length on Fast.`
  return [
    ...habitLines,
    fastLine,
    'Keep the eating window simple: water, a protein-and-plants meal, then stop when comfortably full.',
  ]
}

export async function loadWeightGoal() {
  try {
    const raw = await AsyncStorage.getItem(WEIGHT_GOAL_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

export async function saveWeightGoal(goal) {
  await AsyncStorage.setItem(WEIGHT_GOAL_KEY, JSON.stringify(goal))
}

export async function loadWeightDayPlan() {
  try {
    const raw = await AsyncStorage.getItem(WEIGHT_DAY_PLAN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

async function saveWeightDayPlan(plan) {
  await AsyncStorage.setItem(WEIGHT_DAY_PLAN_KEY, JSON.stringify(plan))
  return plan
}

async function tryCoachWeightNote(goal, localSummary) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await apiCall('/api/chat', {
      method: 'POST',
      signal: controller.signal,
      body: JSON.stringify({
        system: 'You are a cautious wellness coach. Reply in 3-5 sentences. Give practical daily habits and a 12-18h fasting window. Do not promise a timeline as medical fact. Say this is not medical advice. Do not recommend multi-day fasts.',
        messages: [{ role: 'user', content: localSummary }],
      }),
    })
    if (!res.ok) throw new Error(`chat ${res.status}`)
    const json = await res.json()
    return json.content?.[0]?.text || ''
  } finally {
    clearTimeout(timer)
  }
}

export function summarizeWeightPlan(plan) {
  if (!plan) return ''
  const actions = (plan.todayActions || []).map((line, i) => `${i + 1}. ${line}`).join(' ')
  const sourceNote = plan.source === 'coach' && plan.coachNote
    ? plan.coachNote
    : 'This daily plan used on-device rules because Coach could not reach the server.'
  return [
    `Today’s plan for ${plan.goal?.label || 'your weight goal'}: ${actions}`,
    plan.paceNote,
    sourceNote,
    WEIGHT_DISCLAIMER,
    MEDICAL_DISCLAIMER,
  ].filter(Boolean).join(' ')
}

export async function ensureTodayWeightPlan({ data, fasting, goal, forceHabits = false, tryApi = false } = {}) {
  const date = todayKey()
  const storedGoal = goal || await loadWeightGoal()
  if (!storedGoal) return null

  const existing = await loadWeightDayPlan()
  if (!forceHabits && existing?.date === date && existing?.goal?.label === storedGoal.label) {
    return saveWeightDayPlan(withWeightTimeline(existing))
  }

  const habitPlan = forceHabits
    ? await applyFocusAndPlan({ id: 'weight', label: storedGoal.label, raw: storedGoal.raw }, data, { tryApi })
    : await ensureTodayHabitPlan({
      data,
      focus: { id: 'weight', label: storedGoal.label, raw: storedGoal.raw },
      force: existing?.date !== date,
      tryApi: false,
    })

  const fast = recommendFastPlan({ fasting, data })
  const fastHours = Math.min(18, Math.max(12, fast.hours))
  if (!fasting?.active && fasting?.setGoalHours) {
    fasting.setGoalHours(fastHours)
  }

  let plan = {
    date,
    goal: storedGoal,
    habitPlan,
    fastHours,
    todayActions: todayActions(habitPlan, fastHours, fasting?.active),
    paceNote: steadyPaceNote(storedGoal),
    timeline: timelineRange(storedGoal),
    disclaimer: WEIGHT_DISCLAIMER,
    source: 'local',
    coachNote: '',
  }

  if (tryApi) {
    try {
      const note = await tryCoachWeightNote(storedGoal, summarizeWeightPlan(plan))
      if (note) plan = { ...plan, source: 'coach', coachNote: note }
    } catch (e) {
      plan = { ...plan, source: 'local' }
    }
  }

  return saveWeightDayPlan(plan)
}

export async function applyWeightGoal(text, { data, fasting, tryApi = true } = {}) {
  const parsed = parseWeightGoal(text)
  if (!parsed) return null
  await saveWeightGoal(parsed)
  await saveFocusGoal({ id: 'weight', label: parsed.label, raw: parsed.raw })
  return ensureTodayWeightPlan({ data, fasting, goal: parsed, forceHabits: true, tryApi })
}
