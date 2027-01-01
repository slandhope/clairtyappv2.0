import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FASTING_STORAGE_KEY,
  addDays,
  defaultFastingState,
  defaultProtocolState,
  hoursBetween,
  localDayKey,
} from '../constants/fasting'

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function mergeState(raw) {
  const base = defaultFastingState()
  if (!raw || typeof raw !== 'object') return base
  return {
    ...base,
    ...raw,
    history: Array.isArray(raw.history) ? raw.history : [],
    protocol: {
      ...defaultProtocolState(),
      ...(raw.protocol || {}),
      checked: { ...(raw.protocol?.checked || {}) },
      log: { ...defaultProtocolState().log, ...(raw.protocol?.log || {}) },
      archived: Array.isArray(raw.protocol?.archived) ? raw.protocol.archived : [],
    },
  }
}

export function completedDayMap(history) {
  const map = {}
  for (const item of history || []) {
    if (!item?.endedAt) continue
    const key = localDayKey(new Date(item.endedAt))
    const hours = hoursBetween(item.startedAt, item.endedAt)
    if (!map[key] || hours > map[key].hours) {
      map[key] = { hours, metGoal: hours >= (item.goalHours || 0) }
    } else if (hours >= (item.goalHours || 0)) {
      map[key].metGoal = true
    }
  }
  return map
}

export function calcFastingStreak(history, today = new Date()) {
  const map = completedDayMap(history)
  const todayKey = localDayKey(today)
  let cursor = new Date(today)
  if (!map[todayKey]) cursor = addDays(cursor, -1)
  let streak = 0
  while (true) {
    const key = localDayKey(cursor)
    if (!map[key]) break
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function heatmapDays(history, days = 28, today = new Date()) {
  const map = completedDayMap(history)
  const list = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = addDays(today, -i)
    const key = localDayKey(d)
    list.push({
      key,
      date: d,
      hours: map[key]?.hours || 0,
      metGoal: !!map[key]?.metGoal,
      isToday: i === 0,
    })
  }
  return list
}

export function weekHitCount(history, today = new Date()) {
  const map = completedDayMap(history)
  let hits = 0
  for (let i = 0; i < 7; i += 1) {
    if (map[localDayKey(addDays(today, -i))]) hits += 1
  }
  return hits
}

export function historyStats(history) {
  const items = history || []
  if (!items.length) {
    return { count: 0, totalHours: 0, longestHours: 0, lastMonth: 0 }
  }
  const now = Date.now()
  const monthAgo = now - 30 * 24 * 36e5
  let total = 0
  let longest = 0
  let lastMonth = 0
  for (const item of items) {
    const hours = hoursBetween(item.startedAt, item.endedAt)
    total += hours
    if (hours > longest) longest = hours
    if (item.endedAt >= monthAgo) lastMonth += 1
  }
  return { count: items.length, totalHours: total, longestHours: longest, lastMonth }
}

export function useFastingData() {
  const [state, setState] = useState(defaultFastingState)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const raw = await AsyncStorage.getItem(FASTING_STORAGE_KEY)
        if (!cancelled) setState(mergeState(raw ? JSON.parse(raw) : null))
      } catch (e) {
        console.log('fasting load failed:', e.message)
      } finally {
        if (!cancelled) setLoaded(true)
      }
    })()
    return () => { cancelled = true }
  }, [])

  const persist = useCallback(async (next) => {
    setState(next)
    try {
      await AsyncStorage.setItem(FASTING_STORAGE_KEY, JSON.stringify(next))
    } catch (e) {
      console.log('fasting save failed:', e.message)
    }
  }, [])

  const update = useCallback((patch) => {
    setState((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }
      AsyncStorage.setItem(FASTING_STORAGE_KEY, JSON.stringify(next)).catch((e) => {
        console.log('fasting save failed:', e.message)
      })
      return next
    })
  }, [])

  const setGoalHours = useCallback((goalHours) => {
    update({ goalHours })
  }, [update])

  const setPlannedStart = useCallback((plannedStartHour, plannedStartMinute) => {
    update({ plannedStartHour, plannedStartMinute })
  }, [update])

  const setShowLonger = useCallback((showLonger) => {
    update({ showLonger })
  }, [update])

  const dismissDisclaimer = useCallback(() => {
    update({ disclaimerDismissed: true })
  }, [update])

  const startFast = useCallback((startedAt = Date.now(), source = 'start', goalHours) => {
    update((prev) => ({
      ...prev,
      goalHours: goalHours || prev.goalHours,
      active: {
        id: makeId(),
        startedAt,
        goalHours: goalHours || prev.goalHours,
        source,
      },
    }))
  }, [update])

  const cancelFast = useCallback(() => {
    update({ active: null })
  }, [update])

  const endFast = useCallback((endedAt = Date.now()) => {
    update((prev) => {
      if (!prev.active) return prev
      const elapsedH = hoursBetween(prev.active.startedAt, endedAt)
      const record = {
        id: prev.active.id,
        startedAt: prev.active.startedAt,
        endedAt,
        goalHours: prev.active.goalHours,
        hours: elapsedH,
        metGoal: elapsedH >= prev.active.goalHours,
        source: prev.active.source,
      }
      return {
        ...prev,
        active: null,
        history: [record, ...(prev.history || [])],
      }
    })
  }, [update])

  const deleteHistoryItem = useCallback((id) => {
    update((prev) => ({
      ...prev,
      history: (prev.history || []).filter((item) => item.id !== id),
    }))
  }, [update])

  const importHistory = useCallback((payload) => {
    update((prev) => {
      const incoming = mergeState(payload)
      return {
        ...prev,
        ...incoming,
        active: incoming.active || prev.active,
      }
    })
  }, [update])

  const setProtocolVariant = useCallback((variantId) => {
    update((prev) => ({
      ...prev,
      protocol: { ...prev.protocol, variantId },
    }))
  }, [update])

  const toggleProtocolItem = useCallback((itemId) => {
    update((prev) => ({
      ...prev,
      protocol: {
        ...prev.protocol,
        checked: {
          ...prev.protocol.checked,
          [itemId]: !prev.protocol.checked[itemId],
        },
      },
    }))
  }, [update])

  const setProtocolLogField = useCallback((field, value) => {
    update((prev) => ({
      ...prev,
      protocol: {
        ...prev.protocol,
        log: { ...prev.protocol.log, [field]: value },
      },
    }))
  }, [update])

  const startProtocolCycle = useCallback(() => {
    update((prev) => ({
      ...prev,
      protocol: { ...prev.protocol, startedAt: Date.now(), checked: {} },
    }))
  }, [update])

  const resetProtocolChecks = useCallback(() => {
    update((prev) => ({
      ...prev,
      protocol: { ...prev.protocol, checked: {}, startedAt: null },
    }))
  }, [update])

  const archiveProtocolCycle = useCallback(() => {
    update((prev) => {
      const entry = {
        id: makeId(),
        archivedAt: Date.now(),
        variantId: prev.protocol.variantId,
        startedAt: prev.protocol.startedAt,
        checked: prev.protocol.checked,
        log: prev.protocol.log,
      }
      return {
        ...prev,
        protocol: {
          ...defaultProtocolState(),
          variantId: prev.protocol.variantId,
          archived: [entry, ...(prev.protocol.archived || [])],
        },
      }
    })
  }, [update])

  const exportPayload = useMemo(() => state, [state])

  const streak = useMemo(() => calcFastingStreak(state.history), [state.history])
  const heatmap = useMemo(() => heatmapDays(state.history), [state.history])
  const weekHits = useMemo(() => weekHitCount(state.history), [state.history])
  const stats = useMemo(() => historyStats(state.history), [state.history])

  return {
    loaded,
    ...state,
    streak,
    heatmap,
    weekHits,
    stats,
    exportPayload,
    persist,
    setGoalHours,
    setPlannedStart,
    setShowLonger,
    dismissDisclaimer,
    startFast,
    cancelFast,
    endFast,
    deleteHistoryItem,
    importHistory,
    setProtocolVariant,
    toggleProtocolItem,
    setProtocolLogField,
    startProtocolCycle,
    resetProtocolChecks,
    archiveProtocolCycle,
  }
}
