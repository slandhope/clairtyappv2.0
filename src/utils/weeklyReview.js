import AsyncStorage from '@react-native-async-storage/async-storage'
import { HABITS, localDayKey } from '../constants'
import { CLAUDE_UNREACHABLE, coachChat, parseJsonReply } from './coachApi'

export const WEEKLY_REVIEW_KEY = 'clarity-weekly-review-v1'

function dayKeys(count = 7) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (count - 1 - i))
    return localDayKey(d)
  })
}

export function buildLocalWeeklyReview({ history = {}, fasting } = {}) {
  const days = dayKeys(7)
  const counts = {}
  HABITS.forEach((habit) => { counts[habit.id] = 0 })
  let checked = 0
  days.forEach((key) => {
    for (const id of history[key] || []) {
      checked += 1
      if (counts[id] != null) counts[id] += 1
    }
  })

  const ranked = HABITS.map((habit) => ({ ...habit, count: counts[habit.id] || 0 }))
    .sort((a, b) => b.count - a.count)
  const didHabits = ranked.filter((habit) => habit.count >= 3).slice(0, 3)
  const slippedHabits = ranked.filter((habit) => habit.count <= 2).slice(-3).reverse()
  const fasts = (fasting?.history || []).filter((item) => {
    if (!item?.endedAt) return false
    const key = localDayKey(new Date(item.endedAt))
    return days.includes(key)
  })

  const did = didHabits.length
    ? `You kept up ${didHabits.map((habit) => `${habit.shortLabel} (${habit.count}/7)`).join(', ')}.`
    : checked > 0
      ? `You checked ${checked} habits across the last 7 days.`
      : 'No habit checks were saved for the last 7 days.'
  const slipped = slippedHabits.length
    ? `These slipped: ${slippedHabits.map((habit) => `${habit.shortLabel} (${habit.count}/7)`).join(', ')}.`
    : 'No habit slipped below 3 days this week.'
  const fastLine = fasts.length
    ? `You finished ${fasts.length} fast${fasts.length === 1 ? '' : 's'} this week.`
    : 'No finished fasts were saved this week.'
  const focus = slippedHabits[0]?.label || 'the habit that slipped most'
  const nextWeek = `Next week, protect ${focus}, keep water and meals logged, and repeat the fast window that already felt manageable.`

  return {
    date: localDayKey(),
    source: 'fallback',
    did: `${did} ${fastLine}`,
    slipped,
    nextWeek,
    note: `${CLAUDE_UNREACHABLE} This is a short local review from saved habits and fasts.`,
  }
}

export function summarizeWeeklyReview(review) {
  if (!review) return ''
  return [
    review.note,
    `What you did: ${review.did}`,
    `What slipped: ${review.slipped}`,
    `Next week: ${review.nextWeek}`,
  ].filter(Boolean).join('\n')
}

export async function loadWeeklyReview() {
  try {
    const raw = await AsyncStorage.getItem(WEEKLY_REVIEW_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (_e) {
    return null
  }
}

export async function ensureWeeklyReview({ history, fasting, tryApi = true, force = false } = {}) {
  const existing = await loadWeeklyReview()
  if (!force && existing?.date === localDayKey() && (existing.source === 'claude' || !tryApi)) {
    return existing
  }

  const local = buildLocalWeeklyReview({ history, fasting })
  if (!tryApi) {
    await AsyncStorage.setItem(WEEKLY_REVIEW_KEY, JSON.stringify(local))
    return local
  }

  try {
    const reply = await coachChat({
      system: 'Write a weekly wellness review. Return ONLY raw JSON: {"did":"...","slipped":"...","nextWeek":"..."}. Cover what the user did, what slipped, and next week’s plan. Not medical advice. Keep training gradual and do not tell anyone to run through pain.',
      messages: [{
        role: 'user',
        content: JSON.stringify({
          history,
          fasts: (fasting?.history || []).slice(0, 7),
          localReview: local,
        }),
      }],
    })
    const parsed = parseJsonReply(reply)
    const review = {
      date: localDayKey(),
      source: 'claude',
      did: parsed.did || local.did,
      slipped: parsed.slipped || local.slipped,
      nextWeek: parsed.nextWeek || local.nextWeek,
      note: '',
    }
    await AsyncStorage.setItem(WEEKLY_REVIEW_KEY, JSON.stringify(review))
    return review
  } catch (_e) {
    await AsyncStorage.setItem(WEEKLY_REVIEW_KEY, JSON.stringify(local))
    return local
  }
}
