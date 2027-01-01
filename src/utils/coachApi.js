import AsyncStorage from '@react-native-async-storage/async-storage'
import { apiCall } from './api'
import { coachProfilePrompt } from './coachProfile'

export const COACH_CHAT_TIMEOUT_MS = 60000
export const CLAUDE_UNREACHABLE = 'Coach could not reach Claude.'

export const SAFETY_PROMPT = [
  'You are Clarity Coach, a cautious wellness coach.',
  'This is general wellness information, not medical advice.',
  'Default fasting windows must stay between 12 and 18 hours unless the user explicitly asks for longer.',
  'Never recommend a multi-day fast unless the user explicitly asks to customize longer.',
  'Never tell anyone to run through pain. Keep training gradual.',
  'Do not promise a weight-loss timeline as medical fact. A rough range is fine if labeled as not a promise.',
].join(' ')

export async function coachChat({ system, messages, timeoutMs = COACH_CHAT_TIMEOUT_MS } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const userId = await AsyncStorage.getItem('user-id')
    const profileBlock = await coachProfilePrompt()
    const res = await apiCall('/api/chat', {
      method: 'POST',
      signal: controller.signal,
      body: JSON.stringify({
        system: `${SAFETY_PROMPT}\n\n${profileBlock}\n\n${system || ''}`,
        messages: messages || [],
        userId,
      }),
    })
    if (!res.ok) throw new Error(`chat ${res.status}`)
    const json = await res.json()
    const text = json.content?.[0]?.text || json.reply || json.message || ''
    if (!String(text).trim()) throw new Error('empty claude reply')
    return String(text).trim()
  } finally {
    clearTimeout(timer)
  }
}

export function parseJsonReply(text) {
  const match = String(text || '').match(/\{[\s\S]*\}/)
  if (!match) throw new Error('no json')
  return JSON.parse(match[0])
}

export function unreachableMessage(minimal) {
  return `${CLAUDE_UNREACHABLE} ${minimal || 'Try again when the server is reachable.'}`
}

export function shouldReusePlan(existing, { date, tryApi, force } = {}) {
  if (force || !existing || existing.date !== date) return false
  if (existing.source === 'claude') return true
  return !tryApi
}

export function clampFastHours(hours, { askedLonger = false } = {}) {
  const n = Number(hours)
  if (askedLonger && Number.isFinite(n) && n > 18) return n
  if (!Number.isFinite(n) || n <= 0) return 14
  return Math.min(18, Math.max(12, Math.round(n)))
}

export function askedForLongerFast(text) {
  return /\b(20|21|22|23|24|36|48|72)\s*h|\blonger\b|\bextended\b/i.test(String(text || ''))
}
