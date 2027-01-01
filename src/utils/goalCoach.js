import AsyncStorage from '@react-native-async-storage/async-storage'
import { todayKey } from '../constants'
import { coachChat, parseJsonReply, shouldReusePlan, unreachableMessage } from './coachApi'
import { HABIT_DISCLAIMER, applyFocusAndPlan, ensureTodayHabitPlan, saveDailyHabitPlan, saveFocusGoal } from './dailyHabits'

export const LIFESTYLE_GOAL_KEY = 'clarity-lifestyle-goal'
export const LIFESTYLE_DAY_PLAN_KEY = 'clarity-lifestyle-day-plan'

export const GOAL_DISCLAIMER =
  'This is general wellness guidance, not medical advice, a training prescription, or injury treatment. Stop and get help if you feel pain, dizziness, or anything that feels wrong.'

export const LIFESTYLE_GOALS = [
  {
    id: 'marathon',
    label: 'Marathon',
    pattern: /\b(marathon|42\.?2?\s?k|26\.2)\b/,
  },
  {
    id: 'fivek',
    label: '5K',
    pattern: /\b(5\s?k|5km|park\s?run)\b/,
  },
  {
    id: 'tenk',
    label: '10K',
    pattern: /\b(10\s?k|10km)\b/,
  },
  {
    id: 'strength',
    label: 'Get stronger',
    pattern: /\b(get stronger|stronger|strength|lift weights|build muscle|weights)\b/,
  },
  {
    id: 'sleep',
    label: 'Sleep better',
    pattern: /\b(sleep better|better sleep|improve sleep|sleep more)\b/,
  },
  {
    id: 'run',
    label: 'Run more',
    pattern: /\b(start running|run more|learn to run|beginner run)\b/,
  },
]

function hashDate(dateKey) {
  return String(dateKey || '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
}

export function parseLifestyleGoal(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  const q = raw.toLowerCase()
  const found = LIFESTYLE_GOALS.find((goal) => goal.pattern.test(q))
  if (!found) return null
  return { id: found.id, label: found.label, raw }
}

export function isLifestyleGoalRequest(text) {
  return !!parseLifestyleGoal(text)
}

function dayKind(goalId, date) {
  const n = hashDate(date + goalId) % 3
  if (goalId === 'sleep') return 'sleep'
  if (n === 0) return 'easy'
  if (n === 1) return 'rest'
  return 'build'
}

function marathonPlan(kind) {
  if (kind === 'rest') {
    return {
      todayDo: 'Take a rest or easy-walk day. Keep it gentle, drink water, and protect sleep.',
      todayActions: [
        'Walk easily for 20–30 minutes, or rest if your legs feel heavy.',
        'Drink water through the day.',
        'Eat a normal meal with protein and plants.',
        'Aim for a full night of sleep.',
        'Skip hard efforts today so the week can build gradually.',
      ],
      nextStep: 'Tomorrow, do an easy conversational run or walk-run. Keep the jump in distance small.',
    }
  }
  if (kind === 'build') {
    return {
      todayDo: 'Do an easy run a little longer than your recent easy days, still at a talk-able pace.',
      todayActions: [
        'Easy run at a pace where you can speak in short sentences.',
        'Keep any distance increase modest. Do not jump mileage suddenly.',
        'Drink water before and after.',
        'Eat a simple meal afterward.',
        'Sleep well tonight.',
      ],
      nextStep: 'Next, take an easier or rest day. Gradual weeks beat hero days.',
    }
  }
  return {
    todayDo: 'Do an easy run or walk-run. Keep the effort comfortable.',
    todayActions: [
      'Easy run or walk-run for a comfortable amount of time.',
      'Stay at a conversational pace. Stop if you feel sharp pain.',
      'Drink water through the day.',
      'Eat a normal meal with protein and plants.',
      'Protect bedtime so recovery stays on track.',
    ],
    nextStep: 'Tomorrow, rest or walk easily, then build again later in the week.',
  }
}

function racePlan(goal, kind) {
  const name = goal.label
  if (kind === 'rest') {
    return {
      todayDo: `Rest or walk easily while you prepare for a ${name}.`,
      todayActions: [
        'Easy walk or full rest.',
        'Drink water.',
        'Keep meals simple.',
        'Sleep well.',
      ],
      nextStep: `Tomorrow, do an easy ${name} practice session, not an all-out effort.`,
    }
  }
  return {
    todayDo: `Practice easy running for your ${name}. Keep it repeatable.`,
    todayActions: [
      `Easy run or walk-run toward a ${name}, at a comfortable pace.`,
      'Do not sprint the whole session.',
      'Drink water.',
      'Eat a simple meal afterward.',
      'Sleep well tonight.',
    ],
    nextStep: 'Next, take an easier day so the habit can stick.',
  }
}

function strengthPlan(kind) {
  if (kind === 'rest') {
    return {
      todayDo: 'Rest from hard lifting. Walk easily and keep protein and sleep in place.',
      todayActions: [
        'Rest or easy walk.',
        'Eat a protein-containing meal.',
        'Drink water.',
        'Sleep well.',
      ],
      nextStep: 'Tomorrow, do a short full-body strength session with comfortable weights.',
    }
  }
  return {
    todayDo: 'Do a short strength session. Leave a couple of reps in reserve.',
    todayActions: [
      '20–30 minutes of simple strength work: squat, hinge, push, pull, carry.',
      'Use a weight you can control. Stop if form breaks down.',
      'Drink water.',
      'Eat a protein-and-plants meal.',
      'Sleep well so the next session is better.',
    ],
    nextStep: 'Next, take an easier day before the next strength session.',
  }
}

function sleepPlan() {
  return {
    todayDo: 'Protect tonight’s sleep window and keep the evening quiet.',
    todayActions: [
      'Pick a bedtime and stick close to it.',
      'No screens for the last hour before bed.',
      'Do 5 minutes of slow breathing if your mind is busy.',
      'Keep caffeine earlier in the day.',
      'Drink water earlier, not a flood right before bed.',
    ],
    nextStep: 'Tomorrow, repeat the same wind-down so the habit becomes easier.',
  }
}

function buildLocalPlan(goal, date) {
  const kind = dayKind(goal.id, date)
  if (goal.id === 'marathon') return { kind, ...marathonPlan(kind) }
  if (goal.id === 'fivek' || goal.id === 'tenk' || goal.id === 'run') return { kind, ...racePlan(goal, kind) }
  if (goal.id === 'strength') return { kind, ...strengthPlan(kind) }
  return { kind: 'sleep', ...sleepPlan() }
}

export async function loadLifestyleGoal() {
  try {
    const raw = await AsyncStorage.getItem(LIFESTYLE_GOAL_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

export async function saveLifestyleGoal(goal) {
  await AsyncStorage.setItem(LIFESTYLE_GOAL_KEY, JSON.stringify(goal))
}

export async function loadLifestyleDayPlan() {
  try {
    const raw = await AsyncStorage.getItem(LIFESTYLE_DAY_PLAN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

async function saveLifestyleDayPlan(plan) {
  await AsyncStorage.setItem(LIFESTYLE_DAY_PLAN_KEY, JSON.stringify(plan))
  return plan
}

async function tryCoachGoalPlan(goal, data) {
  const reply = await coachChat({
    system: 'Write today’s lifestyle-goal plan. Return ONLY raw JSON, no markdown. Decide today’s habits, what to do, and the next step. Use habitIds from: sleep, exercise, hydration, meditation, nutrition, breathwork, screens. Keep training gradual. Example: {"habits":[{"habitId":"exercise","label":"Easy walk-run","tip":"..."}],"fastHours":14,"todayDo":"...","todayActions":["..."],"nextStep":"...","explanation":"..."}',
    messages: [{
      role: 'user',
      content: `Goal: ${goal.raw || goal.label}. Goal id: ${goal.id}. Habit history: ${JSON.stringify(data?.history || {})}. Habit streak: ${data?.streak || 0}.`,
    }],
  })
  const parsed = parseJsonReply(reply)
  if (!Array.isArray(parsed.habits) || parsed.habits.length < 3) throw new Error('too few habits')
  if (!parsed.todayDo) throw new Error('no today plan')
  return { parsed, reply }
}

export function summarizeGoalPlan(plan) {
  if (!plan) return ''
  if (plan.source !== 'claude') {
    return unreachableMessage(`Fallback for ${plan.goal?.label || 'your goal'}: move easily if it feels comfortable, drink water, eat a simple meal, and sleep. Stop if anything hurts.`)
  }
  const actions = (plan.todayActions || []).map((line, i) => `${i + 1}. ${line}`).join(' ')
  return [
    plan.coachNote || plan.explanation || `For ${plan.goal?.label || 'your goal'}, do this today: ${plan.todayDo}`,
    actions,
    plan.nextStep ? `Next step: ${plan.nextStep}` : '',
    GOAL_DISCLAIMER,
  ].filter(Boolean).join(' ')
}

export async function ensureTodayLifestylePlan({ data, goal, forceHabits = false, tryApi = false } = {}) {
  const date = todayKey()
  const storedGoal = goal || await loadLifestyleGoal()
  if (!storedGoal) return null

  const existing = await loadLifestyleDayPlan()
  if (shouldReusePlan(existing, { date, tryApi, force: forceHabits }) && existing?.goal?.id === storedGoal.id) {
    return existing
  }

  let habitPlan = forceHabits
    ? await applyFocusAndPlan({ id: storedGoal.id, label: storedGoal.label, raw: storedGoal.raw }, data, { tryApi: false })
    : await ensureTodayHabitPlan({
      data,
      focus: { id: storedGoal.id, label: storedGoal.label, raw: storedGoal.raw },
      force: existing?.date !== date,
      tryApi: false,
    })

  let todayDo = 'Move easily if it feels comfortable, drink water, eat a simple meal, and sleep.'
  let todayActions = [todayDo, 'Stop if you feel pain.', 'This is a short fallback until Claude is reachable.']
  let nextStep = 'Try again tomorrow.'
  let source = 'fallback'
  let coachNote = unreachableMessage('Using a short fallback plan until Claude is reachable.')

  if (tryApi) {
    try {
      const { parsed, reply } = await tryCoachGoalPlan(storedGoal, data)
      todayDo = parsed.todayDo || todayDo
      todayActions = Array.isArray(parsed.todayActions) && parsed.todayActions.length ? parsed.todayActions : todayActions
      nextStep = parsed.nextStep || nextStep
      coachNote = parsed.explanation || reply
      source = 'claude'
      if (Array.isArray(parsed.habits) && parsed.habits.length) {
        habitPlan = await saveDailyHabitPlan({
          date,
          focus: { id: storedGoal.id, label: storedGoal.label, raw: storedGoal.raw },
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

  return saveLifestyleDayPlan({
    date,
    goal: storedGoal,
    habitPlan,
    todayDo,
    todayActions,
    nextStep,
    disclaimer: GOAL_DISCLAIMER,
    source,
    coachNote,
  })
}

export async function applyLifestyleGoal(text, { data, tryApi = true } = {}) {
  const parsed = parseLifestyleGoal(text)
  if (!parsed) return null
  await saveLifestyleGoal(parsed)
  await saveFocusGoal({ id: parsed.id, label: parsed.label, raw: parsed.raw })
  return ensureTodayLifestylePlan({ data, goal: parsed, forceHabits: true, tryApi })
}
