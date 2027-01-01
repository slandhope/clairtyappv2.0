import AsyncStorage from '@react-native-async-storage/async-storage'
import { todayKey } from '../constants'
import { MEDICAL_DISCLAIMER } from '../constants/fasting'
import { HABIT_DISCLAIMER, applyFocusAndPlan, ensureTodayHabitPlan, saveDailyHabitPlan, saveFocusGoal } from './dailyHabits'
import { askedForLongerFast, clampFastHours, coachChat, parseJsonReply, shouldReusePlan, unreachableMessage } from './coachApi'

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

async function tryCoachWeightPlan(goal, data, fasting) {
  const reply = await coachChat({
    system: 'Write today’s weight-goal plan. Return ONLY raw JSON, no markdown. Decide the habits, fasting window, and what to do today. Use habitIds from: sleep, exercise, hydration, meditation, nutrition, breathwork, screens. Fast hours must be 12-18 unless the user asked longer. Include a rough week range from 0.25-0.5 kg/week and say it is not a promise. Example: {"habits":[{"habitId":"hydration","label":"Drink water","tip":"..."}],"fastHours":16,"todayDo":"...","todayActions":["..."],"nextStep":"...","explanation":"..."}',
    messages: [{
      role: 'user',
      content: `Goal: ${goal.raw || goal.label}. Amount: ${goal.amount} ${goal.unit}. Approx kg: ${goal.kgApprox}. Habit history: ${JSON.stringify(data?.history || {})}. Fast history: ${JSON.stringify((fasting?.history || []).slice(0, 5))}. Habit streak: ${data?.streak || 0}.`,
    }],
  })
  const parsed = parseJsonReply(reply)
  if (!Array.isArray(parsed.habits) || parsed.habits.length < 3) throw new Error('too few habits')
  if (!parsed.fastHours) throw new Error('no fast hours')
  return { parsed, reply }
}

export function summarizeWeightPlan(plan) {
  if (!plan) return ''
  const actions = (plan.todayActions || []).map((line, i) => `${i + 1}. ${line}`).join(' ')
  if (plan.source !== 'claude') {
    return unreachableMessage(`Fallback for ${plan.goal?.label || 'your weight goal'}: drink water, walk, eat a simple meal, sleep, and use a 14h fast unless you customize. ${plan.paceNote || ''}`)
  }
  return [
    plan.coachNote || plan.explanation || `Today’s plan for ${plan.goal?.label || 'your weight goal'}: ${actions}`,
    plan.paceNote,
    WEIGHT_DISCLAIMER,
    MEDICAL_DISCLAIMER,
  ].filter(Boolean).join(' ')
}

export async function ensureTodayWeightPlan({ data, fasting, goal, forceHabits = false, tryApi = false } = {}) {
  const date = todayKey()
  const storedGoal = goal || await loadWeightGoal()
  if (!storedGoal) return null

  const existing = await loadWeightDayPlan()
  if (shouldReusePlan(existing, { date, tryApi, force: forceHabits }) && existing?.goal?.label === storedGoal.label) {
    return saveWeightDayPlan(withWeightTimeline(existing))
  }

  let habitPlan = forceHabits
    ? await applyFocusAndPlan({ id: 'weight', label: storedGoal.label, raw: storedGoal.raw }, data, { tryApi: false })
    : await ensureTodayHabitPlan({
      data,
      focus: { id: 'weight', label: storedGoal.label, raw: storedGoal.raw },
      force: existing?.date !== date,
      tryApi: false,
    })

  let fastHours = 14
  let todayDo = 'Drink water, walk, eat a simple meal, and sleep.'
  let actions = todayActions(habitPlan, fastHours, fasting?.active)
  let nextStep = 'Repeat the basics tomorrow.'
  let source = 'fallback'
  let coachNote = unreachableMessage('Using a short fallback plan until Claude is reachable.')

  if (tryApi) {
    try {
      const { parsed, reply } = await tryCoachWeightPlan(storedGoal, data, fasting)
      const askedLonger = askedForLongerFast(storedGoal.raw)
      fastHours = clampFastHours(parsed.fastHours, { askedLonger })
      todayDo = parsed.todayDo || todayDo
      actions = Array.isArray(parsed.todayActions) && parsed.todayActions.length ? parsed.todayActions : actions
      nextStep = parsed.nextStep || nextStep
      coachNote = parsed.explanation || reply
      source = 'claude'
      if (Array.isArray(parsed.habits) && parsed.habits.length) {
        habitPlan = await saveDailyHabitPlan({
          date,
          focus: { id: 'weight', label: storedGoal.label, raw: storedGoal.raw },
          habits: parsed.habits.map((habit) => ({
            id: habit.habitId || habit.id,
            label: habit.label || habit.target,
            tip: habit.tip,
            emoji: '✨',
            points: 10,
          })).filter((habit) => habit.id),
          source: 'claude',
          note: coachNote,
          disclaimer: HABIT_DISCLAIMER,
        })
      }
    } catch (e) {
      source = 'fallback'
      coachNote = unreachableMessage('Using a short fallback plan until Claude is reachable.')
    }
  }

  if (!fasting?.active && fasting?.setGoalHours) {
    fasting.setGoalHours(fastHours)
  }

  let plan = {
    date,
    goal: storedGoal,
    habitPlan,
    fastHours,
    todayDo,
    todayActions: actions,
    nextStep,
    paceNote: steadyPaceNote(storedGoal),
    timeline: timelineRange(storedGoal),
    disclaimer: WEIGHT_DISCLAIMER,
    source,
    coachNote,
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
