import AsyncStorage from '@react-native-async-storage/async-storage'

export const COACH_PROFILE_KEY = 'clarity-coach-profile-v1'
export const COACH_PROFILE_PROMPTED_KEY = 'clarity-coach-profile-prompted'

export const SEX_OPTIONS = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'unspecified', label: 'Prefer not to say' },
]

export const ACTIVITY_OPTIONS = [
  { id: 'sedentary', label: 'Mostly sitting' },
  { id: 'light', label: 'Lightly active' },
  { id: 'moderate', label: 'Moderately active' },
  { id: 'active', label: 'Very active' },
]

export function emptyCoachProfile() {
  return {
    age: '',
    sex: '',
    heightUnit: 'cm',
    heightCm: '',
    heightFt: '',
    heightIn: '',
    weightUnit: 'kg',
    weight: '',
    activityLevel: '',
  }
}

function num(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function heightToCm(profile) {
  if (profile?.heightUnit === 'ft') {
    const ft = num(profile.heightFt) || 0
    const inches = num(profile.heightIn) || 0
    const totalIn = ft * 12 + inches
    return totalIn > 0 ? Math.round(totalIn * 2.54 * 10) / 10 : null
  }
  return num(profile?.heightCm)
}

export function weightToKg(profile) {
  const weight = num(profile?.weight)
  if (weight == null) return null
  return profile?.weightUnit === 'lb' ? Math.round(weight * 0.453592 * 10) / 10 : weight
}

export function normalizeCoachProfile(input = {}) {
  const base = { ...emptyCoachProfile(), ...input }
  const heightCm = heightToCm(base)
  const weightKg = weightToKg(base)
  return {
    ...base,
    age: base.age === '' || base.age == null ? '' : String(base.age),
    heightCm: heightCm == null ? (base.heightCm || '') : String(heightCm),
    weightKg: weightKg,
    updatedAt: Date.now(),
  }
}

export async function loadCoachProfile() {
  try {
    const raw = await AsyncStorage.getItem(COACH_PROFILE_KEY)
    return raw ? { ...emptyCoachProfile(), ...JSON.parse(raw) } : emptyCoachProfile()
  } catch (e) {
    return emptyCoachProfile()
  }
}

export async function saveCoachProfile(profile) {
  const next = normalizeCoachProfile(profile)
  await AsyncStorage.setItem(COACH_PROFILE_KEY, JSON.stringify(next))
  await AsyncStorage.setItem(COACH_PROFILE_PROMPTED_KEY, 'yes')
  return next
}

export async function markCoachProfilePrompted() {
  await AsyncStorage.setItem(COACH_PROFILE_PROMPTED_KEY, 'yes')
}

export async function wasCoachProfilePrompted() {
  return (await AsyncStorage.getItem(COACH_PROFILE_PROMPTED_KEY)) === 'yes'
}

export function coachProfileSummary(profile) {
  if (!profile) return 'No personal details saved yet.'
  const bits = []
  if (profile.age) bits.push(`${profile.age} years`)
  if (profile.sex && profile.sex !== 'unspecified') bits.push(profile.sex)
  const heightCm = heightToCm(profile)
  if (heightCm) bits.push(`${heightCm} cm`)
  if (profile.weight) bits.push(`${profile.weight} ${profile.weightUnit || 'kg'}`)
  const activity = ACTIVITY_OPTIONS.find((item) => item.id === profile.activityLevel)
  if (activity) bits.push(activity.label)
  return bits.length ? bits.join(' · ') : 'No personal details saved yet.'
}

export async function coachProfilePrompt() {
  const profile = await loadCoachProfile()
  const name = await AsyncStorage.getItem('user-name')
  const heightCm = heightToCm(profile)
  const weightKg = weightToKg(profile)
  const missing = []
  if (!profile.age) missing.push('age')
  if (!profile.sex) missing.push('sex')
  if (!heightCm) missing.push('height')
  if (!weightKg) missing.push('weight')

  return [
    'USER PROFILE (saved on this device):',
    `- Name: ${name || 'not provided'}`,
    `- Age: ${profile.age || 'not provided'}`,
    `- Sex: ${profile.sex || 'not provided'}`,
    `- Height: ${heightCm ? `${heightCm} cm` : 'not provided'}`,
    `- Weight: ${profile.weight ? `${profile.weight} ${profile.weightUnit || 'kg'}${weightKg ? ` (${weightKg} kg)` : ''}` : 'not provided'}`,
    `- Activity level: ${profile.activityLevel || 'not provided'}`,
    missing.length
      ? `- Missing fields: ${missing.join(', ')}. Do not invent them.`
      : '- Use these details for coaching context. This is not medical advice.',
  ].join('\n')
}
