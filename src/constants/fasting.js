export const FASTING_STORAGE_KEY = 'clarity-fasting-v1'

export const DEFAULT_GOAL_HOURS = 16

export const STANDARD_LENGTHS = [12, 14, 16, 18, 20, 24]
export const LONGER_LENGTHS = [36, 48, 72, 80, 96]
export const ALL_LENGTHS = [...STANDARD_LENGTHS, ...LONGER_LENGTHS]

export const LENGTH_HINTS = {
  12: 'Overnight window',
  14: 'Gentle daily rhythm',
  16: 'Classic 16:8 window',
  18: 'Longer eating gap',
  20: 'Very short eating window',
  24: 'Full-day fast',
  36: 'Overnight plus a day',
  48: 'Two-day fast',
  72: 'Three-day fast',
  80: 'Multi-day water phase',
  96: 'Four-day fast',
}

export const MEDICAL_DISCLAIMER =
  'Fasting is general wellness information, not medical advice. If you are pregnant, breastfeeding, under 18, underweight, or have a medical condition, please talk with a clinician before fasting. Stop if you feel faint, confused, or unwell.'

export const EXTENDED_DISCLAIMER =
  'Fasts longer than 24 hours carry more risk. Do not start a multi-day fast without clinician guidance if you take medication, have diabetes, blood-pressure issues, kidney or liver disease, gallstones, or a history of disordered eating.'

export function localDayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

export function formatHoursLabel(hours) {
  if (hours < 1) return `${Math.round(hours * 60)}m`
  const whole = Math.floor(hours)
  const mins = Math.round((hours - whole) * 60)
  if (!mins) return `${whole}h`
  return `${whole}h ${mins}m`
}

export function formatWhen(ts) {
  const d = new Date(ts)
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatTime(ts) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function hoursBetween(startMs, endMs) {
  return Math.max(0, (endMs - startMs) / 36e5)
}

const STAGE_COPY = [
  { from: 0, title: 'Settling in', body: 'Your last meal is still being digested. Hunger often comes in waves and usually eases if you sip water and wait.' },
  { from: 4, title: 'Digesting winds down', body: 'Insulin is falling. Many people notice a quieter stomach. Keep fluids going and skip intense workouts if you feel lightheaded.' },
  { from: 8, title: 'Using stored fuel', body: 'The body leans more on stored glycogen. A short walk is usually fine. Watch for a dip in energy rather than pushing through pain.' },
  { from: 12, title: 'Overnight window complete', body: 'A 12-hour fast is done. Hunger may rise as mealtime approaches. If this is your goal, plan a calm first meal with protein and plants.' },
  { from: 14, title: 'Between 14 and 16 hours', body: 'Fat use typically increases as glycogen stores drop. Some people feel sharper; others feel irritable. Both can be normal for a first few fasts.' },
  { from: 16, title: 'Classic fasting window', body: 'Sixteen hours is a common daily target. If this is your goal, you can end now. If you continue, stay hydrated and keep the pace easy.' },
  { from: 18, title: 'Longer daily fast', body: 'The eating gap is wide. Salt your water lightly if you feel tired. Avoid driving or hard training if concentration slips.' },
  { from: 20, title: 'Approaching a full day', body: 'Ketone production often becomes more noticeable. Break the fast gently if you stop: small portions, not a feast.' },
  { from: 24, title: 'Full day fasted', body: 'You have gone a full day without food. This is no longer a casual overnight window. Rest, drink, and consider whether continuing is wise today.' },
  { from: 36, title: 'Second day', body: 'Glycogen is low and the body relies more on fat. Many people describe a mix of calm and low stamina. Light movement only.' },
  { from: 48, title: 'Two days in', body: 'Extended fasting needs extra care with fluids, rest, and electrolytes. If you planned a shorter fast, this is a reasonable time to stop.' },
  { from: 72, title: 'Three days in', body: 'Multi-day fasting is demanding. Stay close to help, keep sodium in mind, and have a gentle refeed plan ready before you break.' },
  { from: 80, title: 'Long water-fast range', body: 'You are in territory that should only continue if you planned it, feel stable, and can refeed slowly. Ending the fast is always allowed.' },
  { from: 96, title: 'Four days and beyond', body: 'This is high-risk territory. Medical supervision is the safer path. If you continue, watch for dizziness, racing heart, or confusion and stop.' },
]

export function coachingForElapsed(elapsedMs, goalHours) {
  const hours = elapsedMs / 36e5
  let stage = STAGE_COPY[0]
  for (const item of STAGE_COPY) {
    if (hours >= item.from) stage = item
  }
  const hourNow = Math.floor(hours)
  const remaining = Math.max(0, goalHours - hours)
  return {
    hourNow,
    stageTitle: stage.title,
    stageBody: stage.body,
    remainingHours: remaining,
    goalReached: hours >= goalHours,
  }
}

export function hourByHourLines(goalHours, elapsedMs = 0) {
  const maxHour = Math.max(goalHours, Math.ceil(elapsedMs / 36e5), 12)
  const cap = Math.min(maxHour, 96)
  const lines = []
  for (let h = 0; h <= cap; h += 1) {
    let copy = STAGE_COPY[0]
    for (const item of STAGE_COPY) {
      if (h >= item.from) copy = item
    }
    lines.push({
      hour: h,
      title: h === 0 ? 'Hour 0 · last bite' : `Hour ${h}`,
      body: copy.body,
      stage: copy.title,
    })
  }
  return lines
}

export const PROTOCOL_VARIANTS = [
  {
    id: 'A',
    name: 'Variant A',
    label: '72 + 24h',
    waterHours: 72,
    brothHours: 24,
    days: '4 days',
    summary: 'Shorter water phase with a one-day broth tail. Easier to schedule.',
  },
  {
    id: 'C',
    name: 'Variant C',
    label: '80 + 48h',
    waterHours: 80,
    brothHours: 48,
    days: '5+ days',
    summary: 'Default quarterly cycle: longer water phase, two-day broth tail.',
    isDefault: true,
  },
  {
    id: 'B',
    name: 'Variant B',
    label: '96 + 24h',
    waterHours: 96,
    brothHours: 24,
    days: '5 days',
    summary: 'Longest water-only stretch. Needs the most recovery afterward.',
  },
  {
    id: 'D',
    name: 'Variant D',
    label: '80 + 72h',
    waterHours: 80,
    brothHours: 72,
    days: '~6.5 days',
    summary: 'Same 80-hour water phase with a longer broth exit.',
  },
]

export function protocolChecklist(variant) {
  const water = variant.waterHours
  const broth = variant.brothHours
  const total = water + broth
  return [
    {
      id: 'prep',
      title: 'Week before',
      items: [
        'Talk with a clinician if you take any medication or have a health condition.',
        'Clear the calendar so the fast is the hard part, not work or travel.',
        'Stock water, a pinch of salt, and simple broth ingredients.',
        'Plan the first two refeed meals before you start.',
        'Tell someone you trust the start and expected end times.',
      ],
    },
    {
      id: 'start',
      title: 'Last meal and start',
      items: [
        'Eat a normal meal you enjoy. Do not binge or restrict protein beforehand.',
        'Note the exact start time on the Fast tab.',
        'Drink water with a little salt in the evening if you usually feel drained overnight.',
      ],
    },
    {
      id: 'h0',
      title: 'Hours 0–24 · transition',
      items: [
        'Keep the day ordinary: walk, work, sleep on time.',
        'Drink water when thirsty. Black coffee or plain tea is optional.',
        'Skip hard training if you feel shaky; an easy session is usually fine on day one.',
        'Write down hunger waves. They often pass within 20–30 minutes.',
      ],
    },
    {
      id: 'h24',
      title: 'Hours 24–36 · harder window',
      items: [
        'Expect lower energy. This is a common point where people stop.',
        'Sip salted water. Rest if you feel dizzy or foggy.',
        'Keep movement to walks and stretching.',
        'Re-read the disclaimer. Ending early is allowed.',
      ],
    },
    {
      id: 'h36',
      title: 'Hours 36–48 · settling',
      items: [
        'Hunger often quiets. Energy may return in a calmer way.',
        'Protect sleep. Avoid late caffeine if it wrecks your night.',
        'Keep electrolytes simple: water plus a small amount of salt, unless a clinician says otherwise.',
      ],
    },
    {
      id: 'h48',
      title: `Hours 48–${water} · water phase`,
      items: [
        'Stay near people who know you are fasting.',
        'No hero workouts. Walk, read, and rest.',
        'If you feel confused, faint, or have chest pain, stop and seek care.',
        water >= 80
          ? 'Past 80 hours, treat the remaining water phase as optional, not a test of willpower.'
          : 'Check your planned water-phase end time before you sleep.',
      ],
    },
    {
      id: 'broth',
      title: `Hours ${water}–${total} · broth tail (${broth}h)`,
      items: [
        'Shift from water-only to warm broth in small cups.',
        'Keep broth simple: simmered bones or vegetables, salt, no heavy cream or sugar.',
        'Eat slowly. The goal is a gentle landing, not a full meal yet.',
        'Continue resting. Do not jump into heavy training on broth days.',
      ],
    },
    {
      id: 'refeed',
      title: 'Refeed day 1',
      items: [
        'Break with a small, easy meal: cooked vegetables, broth, a little protein.',
        'Wait a few hours before a second meal. Do not graze all day.',
        'Avoid a large sugary load as the first food.',
        'Note how you feel two hours after the first meal.',
      ],
    },
    {
      id: 'rebuild',
      title: 'Refeed days 2–3',
      items: [
        'Return toward normal meals in modest portions.',
        'Add walking first; save harder training for when digestion feels settled.',
        'Sleep and protein matter more than catching up on missed calories in one sitting.',
      ],
    },
    {
      id: 'after',
      title: 'Days 4–14 · rebuild',
      items: [
        'Keep regular meals, hydration, and sleep.',
        'Log what you would change next cycle.',
        'Leave at least 2–3 months before repeating a multi-day fast.',
      ],
    },
  ]
}

export const PROTOCOL_NOTES = [
  {
    title: 'What this plan is',
    body: 'A checklist for a planned water-plus-broth cycle. The water phase is the demanding part. The broth phase is a slow exit. This is educational structure, not a prescription.',
  },
  {
    title: 'Cadence',
    body: 'If you complete a cycle, space the next one by roughly a quarter. Repeating multi-day fasts too often is harder on recovery than picking a slightly shorter variant.',
  },
  {
    title: 'Training',
    body: 'Day one can include normal activity. From day two onward, prefer walking. Hard sessions belong after you have been eating normally again.',
  },
  {
    title: 'Breaking the fast',
    body: 'The first meal is part of the protocol. Small, warm, salty, and simple beats a large restaurant meal. If you feel bloated or unwell, pause and get advice.',
  },
  {
    title: 'When to stop',
    body: 'Stop for dizziness, fainting, vomiting, confusion, a racing heartbeat, or any symptom that feels wrong. A shorter fast that you finish safely is better than a longer one you force.',
  },
]

export const PROTOCOL_SOURCES = [
  'Longo VD, Mattson MP. Fasting: molecular mechanisms and clinical applications. Cell Metab. 2014.',
  'Cahill GF Jr. Fuel metabolism in starvation. Annu Rev Nutr. 2006.',
  'Anton SD, et al. Flipping the metabolic switch. Obesity. 2018.',
  'de Cabo R, Mattson MP. Effects of intermittent fasting on health, aging, and disease. N Engl J Med. 2019.',
]

export const COMING_SOON_TRACKS = [
  { id: 'clarity', title: 'Mental clarity', blurb: 'Daily 14–18h windows aimed at focus. Use the Fast timer in the meantime.' },
  { id: 'ramadan', title: 'Ramadan', blurb: 'Sunrise-to-sunset timing needs a dedicated calendar. Not ready yet.' },
  { id: 'athletic', title: 'Athletic', blurb: 'Training-aware windows are still in review.' },
  { id: 'weight', title: 'Weight loss', blurb: 'A slower eating-pattern track is still in review.' },
]

export function defaultProtocolState() {
  return {
    variantId: 'C',
    checked: {},
    startedAt: null,
    log: {
      start: '',
      waterEnd: '',
      brothEnd: '',
      lowestWeight: '',
      weightAfter: '',
      clarityPeak: '',
      worstHour: '',
      training: '',
      sleep: '',
      notes: '',
    },
    archived: [],
  }
}

export function defaultFastingState() {
  return {
    goalHours: DEFAULT_GOAL_HOURS,
    showLonger: false,
    disclaimerDismissed: false,
    plannedStartHour: null,
    plannedStartMinute: null,
    active: null,
    history: [],
    protocol: defaultProtocolState(),
  }
}
