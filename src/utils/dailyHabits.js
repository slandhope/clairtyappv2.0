import AsyncStorage from '@react-native-async-storage/async-storage'
import { HABITS, todayKey } from '../constants'
import { apiCall } from './api'

export const DAILY_HABITS_KEY = 'clarity-daily-habits-v1'
export const FOCUS_GOAL_KEY = 'clarity-focus-goal'
export const HABIT_DISCLAIMER =
  'These habits are general wellness suggestions, not medical advice. Adjust them if something does not feel right for you.'

export const FOCUS_OPTIONS = [
  { id: 'water', label: 'Drink water', keywords: ['water', 'hydrat', 'drink'] },
  { id: 'sleep', label: 'Sleep', keywords: ['sleep', 'rest better', 'bedtime'] },
  { id: 'walk', label: 'Walk / move', keywords: ['walk', 'move', 'exercise', 'steps', 'workout'] },
  { id: 'screens', label: 'Less screens', keywords: ['screen', 'phone', 'scroll', 'doomscroll'] },
  { id: 'nutrition', label: 'Eat well', keywords: ['eat', 'food', 'nutrition', 'meal', 'veg'] },
  { id: 'calm', label: 'Calm / breath', keywords: ['calm', 'stress', 'breath', 'meditat', 'anxiety'] },
]

const FOCUS_CORE = {
  water: 'hydration',
  sleep: 'sleep',
  walk: 'exercise',
  screens: 'screens',
  nutrition: 'nutrition',
  calm: 'breathwork',
  weight: 'hydration',
  marathon: 'exercise',
  fivek: 'exercise',
  tenk: 'exercise',
  strength: 'exercise',
  run: 'exercise',
}

const WEIGHT_CORE_IDS = ['hydration', 'exercise', 'nutrition', 'sleep']
const ENDURANCE_CORE_IDS = ['exercise', 'hydration', 'sleep', 'nutrition']
const STRENGTH_CORE_IDS = ['exercise', 'nutrition', 'sleep', 'hydration']
const SLEEP_CORE_IDS = ['sleep', 'screens', 'breathwork', 'hydration']

const FOCUS_COPY = {
  water: {
    hydration: { label: 'Drink 2L of water', tip: 'Keep a bottle nearby and sip through the day.' },
  },
  sleep: {
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Pick a bedtime and protect the last hour before it.' },
  },
  walk: {
    exercise: { label: 'Walk or move for 30 min', tip: 'A brisk walk counts. Keep the pace comfortable.' },
  },
  screens: {
    screens: { label: 'No screens 1 hour before bed', tip: 'Park the phone outside the bed routine.' },
  },
  nutrition: {
    nutrition: { label: 'Eat one whole-foods meal', tip: 'Build the plate around plants, protein, and color.' },
  },
  calm: {
    breathwork: { label: 'Do a 5 min stress reset', tip: 'Slow breathing is enough. Stop if you feel dizzy.' },
    meditation: { label: 'Sit for 10 min of mindfulness', tip: 'A short sit still counts.' },
  },
  weight: {
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day, including around meals.' },
    exercise: { label: 'Walk or move for 30 min', tip: 'Keep the pace comfortable and repeatable.' },
    nutrition: { label: 'Eat a protein-and-plants meal', tip: 'Build a simple plate and stop when comfortably full.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Protect bedtime so hunger and energy stay steadier tomorrow.' },
  },
  marathon: {
    exercise: { label: 'Easy run, walk-run, or rest', tip: 'Keep today comfortable. Stop if you feel sharp pain.' },
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day, including around the run.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Recovery is part of marathon training.' },
    nutrition: { label: 'Eat a protein-and-plants meal', tip: 'Keep meals normal and steady, not extreme.' },
  },
  fivek: {
    exercise: { label: 'Easy run or walk-run', tip: 'Practice comfortably. Save all-out efforts for later.' },
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Easy days work better after a full night.' },
  },
  tenk: {
    exercise: { label: 'Easy run or walk-run', tip: 'Keep the pace conversational.' },
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Protect recovery.' },
  },
  run: {
    exercise: { label: 'Easy walk-run', tip: 'Short and comfortable is enough for today.' },
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Rest helps a new running habit stick.' },
  },
  strength: {
    exercise: { label: 'Short strength session or rest', tip: 'Use controlled weights and stop if form breaks.' },
    nutrition: { label: 'Eat a protein-and-plants meal', tip: 'A normal meal is enough. No extreme diet needed.' },
    sleep: { label: 'Aim for 8 hours of sleep', tip: 'Strength improves between sessions, not only during them.' },
    hydration: { label: 'Drink 2L of water', tip: 'Sip through the day.' },
  },
}

function hashDate(dateKey) {
  return String(dateKey || '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
}

function habitById(id) {
  return HABITS.find((habit) => habit.id === id)
}

function decorateHabit(habit, focusId) {
  const override = FOCUS_COPY[focusId]?.[habit.id] || {}
  return {
    id: habit.id,
    label: override.label || habit.label,
    emoji: habit.emoji,
    tip: override.tip || habit.science,
    points: habit.pts,
    color: habit.color,
  }
}

export function parseFocus(text) {
  const q = String(text || '').toLowerCase()
  if (!q.trim()) return null
  return FOCUS_OPTIONS.find((option) => option.keywords.some((keyword) => q.includes(keyword))) || null
}

export function isFocusRequest(text) {
  const q = String(text || '').trim().toLowerCase()
  if (!q) return false
  if (/^(why|what|how|explain)\b/.test(q)) return false
  const focus = parseFocus(q)
  if (!focus) return false
  return q.length < 48 || /focus|want|today|habit|help me|need to|goal|please/.test(q)
}

function last7Frequency(history = {}) {
  const counts = {}
  HABITS.forEach((habit) => { counts[habit.id] = 0 })
  for (let i = 0; i < 7; i += 1) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = d.toISOString().split('T')[0]
    for (const id of history[key] || []) {
      if (counts[id] != null) counts[id] += 1
    }
  }
  return counts
}

export function generateLocalDailyHabits({ focusId, history, date = todayKey() } = {}) {
  const coreId = FOCUS_CORE[focusId] || null
  const freq = last7Frequency(history)
  const ranked = [...HABITS].sort((a, b) => {
    if (freq[a.id] !== freq[b.id]) return freq[a.id] - freq[b.id]
    return a.id.localeCompare(b.id)
  })
  const ids = []
  if (focusId === 'weight') {
    ids.push(...WEIGHT_CORE_IDS)
  } else if (focusId === 'marathon' || focusId === 'fivek' || focusId === 'tenk' || focusId === 'run') {
    ids.push(...ENDURANCE_CORE_IDS)
  } else if (focusId === 'strength') {
    ids.push(...STRENGTH_CORE_IDS)
  } else if (focusId === 'sleep') {
    ids.push(...SLEEP_CORE_IDS)
  } else if (coreId) {
    ids.push(coreId)
  }
  const pool = ranked.map((habit) => habit.id).filter((id) => !ids.includes(id))
  const start = pool.length ? hashDate(date + (focusId || 'default')) % pool.length : 0
  const rotated = pool.slice(start).concat(pool.slice(0, start))
  for (const id of rotated) {
    if (ids.length >= 5) break
    if (!ids.includes(id)) ids.push(id)
  }
  while (ids.length < 4) {
    const next = HABITS.find((habit) => !ids.includes(habit.id))
    if (!next) break
    ids.push(next.id)
  }
  return ids.map((id) => decorateHabit(habitById(id), focusId)).filter(Boolean)
}

export async function loadFocusGoal() {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_GOAL_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

export async function saveFocusGoal(focus) {
  await AsyncStorage.setItem(FOCUS_GOAL_KEY, JSON.stringify(focus))
}

export async function loadDailyHabitPlan() {
  try {
    const raw = await AsyncStorage.getItem(DAILY_HABITS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

export async function saveDailyHabitPlan(plan) {
  await AsyncStorage.setItem(DAILY_HABITS_KEY, JSON.stringify(plan))
  return plan
}

function normalizeApiHabits(goals = [], focusId) {
  const seen = new Set()
  const habits = []
  for (const goal of goals) {
    const id = goal.habitId || goal.id
    const base = habitById(id)
    if (!base || seen.has(id)) continue
    seen.add(id)
    habits.push({
      ...decorateHabit(base, focusId),
      label: goal.target || goal.label || decorateHabit(base, focusId).label,
      tip: goal.tip || decorateHabit(base, focusId).tip,
    })
  }
  return habits
}

async function tryCoachHabitPlan({ focus, data, localHabits }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await apiCall('/api/chat', {
      method: 'POST',
      signal: controller.signal,
      body: JSON.stringify({
        system: `You help pick today's wellness habits. Return ONLY raw JSON, no markdown. Use ONLY these habitIds: sleep, exercise, hydration, meditation, nutrition, breathwork, screens. Pick 4 or 5 habits. Put the user's focus first. This is not medical advice. Example: {"goals":[{"habitId":"hydration","target":"Drink 2L of water","tip":"Sip through the day"}]}`,
        messages: [{
          role: 'user',
          content: `Today's focus: ${focus?.label || 'balanced day'}. Recent completed habit ids by date: ${JSON.stringify(data?.history || {})}. Local draft: ${localHabits.map((h) => h.id).join(', ')}.`,
        }],
      }),
    })
    if (!res.ok) throw new Error(`chat ${res.status}`)
    const json = await res.json()
    const reply = json.content?.[0]?.text || ''
    const match = reply.match(/\{[\s\S]*\}/)
    if (!match) throw new Error('no json')
    const parsed = JSON.parse(match[0])
    const habits = normalizeApiHabits(parsed.goals || parsed.habits || [], focus?.id)
    if (habits.length < 3) throw new Error('too few habits')
    const coreId = FOCUS_CORE[focus?.id]
    if (coreId && !habits.some((habit) => habit.id === coreId)) {
      habits.unshift(decorateHabit(habitById(coreId), focus?.id))
    }
    return habits.slice(0, 5)
  } finally {
    clearTimeout(timer)
  }
}

export async function ensureTodayHabitPlan({ data, focus, force = false, tryApi = false } = {}) {
  const date = todayKey()
  const storedFocus = focus || await loadFocusGoal()
  const existing = await loadDailyHabitPlan()
  if (!force && existing?.date === date && Array.isArray(existing.habits) && existing.habits.length) {
    return existing
  }

  const localHabits = generateLocalDailyHabits({
    focusId: storedFocus?.id,
    history: data?.history || {},
    date,
  })
  let plan = {
    date,
    focus: storedFocus,
    habits: localHabits,
    source: 'local',
    disclaimer: HABIT_DISCLAIMER,
  }

  if (tryApi) {
    try {
      const apiHabits = await tryCoachHabitPlan({ focus: storedFocus, data, localHabits })
      plan = { ...plan, habits: apiHabits, source: 'coach' }
    } catch (e) {
      plan = { ...plan, source: 'local' }
    }
  }

  return saveDailyHabitPlan(plan)
}

export async function applyFocusAndPlan(focusInput, data, { tryApi = true } = {}) {
  const parsed = typeof focusInput === 'string' ? parseFocus(focusInput) : focusInput
  const focus = parsed
    ? { id: parsed.id, label: parsed.label, raw: typeof focusInput === 'string' ? focusInput : parsed.label }
    : { id: null, label: typeof focusInput === 'string' ? focusInput : 'Balanced day', raw: focusInput }
  await saveFocusGoal(focus)
  return ensureTodayHabitPlan({ data, focus, force: true, tryApi })
}

export function summarizePlan(plan) {
  const labels = (plan?.habits || []).map((habit) => habit.label).join(', ')
  const focusLabel = plan?.focus?.label || 'a balanced day'
  const sourceNote = plan?.source === 'coach'
    ? 'Coach refined this list from your goal and recent history.'
    : 'This list used on-device rules because Coach could not reach the server.'
  return `Today’s Home habits follow ${focusLabel}: ${labels}. ${sourceNote} ${HABIT_DISCLAIMER}`
}
