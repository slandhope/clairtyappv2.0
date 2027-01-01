import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import { Pedometer } from 'expo-sensors'
import { useEffect, useState } from 'react'
import { Alert, AppState, Platform } from 'react-native'
import { apiCall } from '../utils/api'

// @kingstinct/react-native-healthkit depends on react-native-nitro-modules,
// which is NOT available in Expo Go. Never import it at module top-level.
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient

export const STEPS_STORAGE_KEY = 'clarity-steps-v1'
const HABIT_STORAGE_KEY = 'clarity-data-v1'
const MOTION_CONNECTED_KEY = 'motion-connected'
const HEALTH_CONNECTED_KEY = 'health-connected'

export function localDayKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getHealthKit() {
  if (isExpoGo || Platform.OS !== 'ios') return null
  try {
    return require('@kingstinct/react-native-healthkit')
  } catch (e) {
    console.log('HealthKit unavailable:', e.message)
    return null
  }
}

function startOfLocalDay(date = new Date()) {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  return start
}

const listeners = new Set()
let snapshot = {
  connected: false,
  steps: 0,
  sleepHours: 0,
  activeMinutes: 0,
  date: localDayKey(),
  pendingSync: false,
  source: null,
}
let habitToggle = null
let habitIds = []
let started = false
let watchSub = null
let retryTimer = null
let refreshTimer = null
let watchBaseline = 0
let exerciseAlertDate = null

function emit() {
  listeners.forEach((listener) => listener(snapshot))
}

function setSnapshot(patch) {
  snapshot = { ...snapshot, ...patch }
  emit()
}

async function readSaved() {
  try {
    const raw = await AsyncStorage.getItem(STEPS_STORAGE_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw)
    if (!saved || saved.date !== localDayKey()) return null
    return {
      steps: Number(saved.steps) || 0,
      sleepHours: Number(saved.sleepHours) || 0,
      activeMinutes: Number(saved.activeMinutes) || 0,
      pendingSync: !!saved.pendingSync,
      source: saved.source || null,
    }
  } catch (e) {
    console.log('steps restore failed:', e.message)
    return null
  }
}

async function persist() {
  try {
    let days = {}
    try {
      const raw = await AsyncStorage.getItem(STEPS_STORAGE_KEY)
      const prev = raw ? JSON.parse(raw) : null
      if (prev?.days && typeof prev.days === 'object') days = { ...prev.days }
      if (prev?.date && Number(prev.steps) > 0 && days[prev.date] == null) {
        days[prev.date] = Number(prev.steps) || 0
      }
    } catch (_e) {}
    days[snapshot.date] = snapshot.steps
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 30)
    const cutoffKey = localDayKey(cutoff)
    Object.keys(days).forEach((day) => {
      if (day < cutoffKey) delete days[day]
    })
    await AsyncStorage.setItem(STEPS_STORAGE_KEY, JSON.stringify({
      date: snapshot.date,
      steps: snapshot.steps,
      sleepHours: snapshot.sleepHours,
      activeMinutes: snapshot.activeMinutes,
      pendingSync: snapshot.pendingSync,
      source: snapshot.source,
      days,
      updatedAt: Date.now(),
    }))
  } catch (e) {
    console.log('steps persist failed:', e.message)
  }
}

export async function loadStepDays() {
  try {
    const raw = await AsyncStorage.getItem(STEPS_STORAGE_KEY)
    const saved = raw ? JSON.parse(raw) : null
    const days = saved?.days && typeof saved.days === 'object' ? { ...saved.days } : {}
    if (saved?.date && Number(saved.steps) > 0) {
      days[saved.date] = Math.max(Number(days[saved.date]) || 0, Number(saved.steps) || 0)
    }
    return days
  } catch (e) {
    return {}
  }
}

async function readLocalHabits() {
  try {
    const raw = await AsyncStorage.getItem(HABIT_STORAGE_KEY)
    if (!raw) return { history: {}, seenMilestones: [] }
    const data = JSON.parse(raw)
    return {
      history: data.history || {},
      seenMilestones: data.seenMilestones || [],
    }
  } catch (_e) {
    return { history: {}, seenMilestones: [] }
  }
}

async function syncToServer() {
  try {
    const userId = await AsyncStorage.getItem('user-id')
    if (!userId) {
      setSnapshot({ pendingSync: true })
      await persist()
      return false
    }
    const name = await AsyncStorage.getItem('user-name') || 'User'
    const pushToken = await AsyncStorage.getItem('push-token')
    const local = await readLocalHabits()
    const res = await apiCall('/api/sync', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        name,
        history: local.history,
        seenMilestones: local.seenMilestones,
        steps: snapshot.steps,
        sleepHours: snapshot.sleepHours,
        pushToken,
      }),
    })
    if (!res.ok) {
      setSnapshot({ pendingSync: true })
      await persist()
      console.log('fitness sync failed:', res.status)
      return false
    }
    setSnapshot({ pendingSync: false })
    await persist()
    console.log('fitness synced to server:', snapshot.steps, 'steps')
    return true
  } catch (e) {
    setSnapshot({ pendingSync: true })
    await persist()
    console.log('fitness sync failed:', e.message)
    return false
  }
}

async function readHealthKitSteps(HK, start, end) {
  if (typeof HK.queryStatisticsForQuantity === 'function') {
    try {
      const stats = await HK.queryStatisticsForQuantity(
        'HKQuantityTypeIdentifierStepCount',
        ['cumulativeSum'],
        { filter: { date: { startDate: start, endDate: end } }, unit: 'count' }
      )
      const quantity = stats?.sumQuantity?.quantity
      if (typeof quantity === 'number') return Math.round(quantity)
    } catch (e) {
      console.log('healthkit stats failed:', e.message)
    }
  }

  const stepSamples = await HK.queryQuantitySamples(
    'HKQuantityTypeIdentifierStepCount',
    { from: start, to: end, unit: 'count' }
  )
  if (!stepSamples || stepSamples.length === 0) return 0
  return Math.round(stepSamples.reduce((sum, sample) => sum + sample.quantity, 0))
}

async function readPedometerSteps(start, end) {
  if (Platform.OS !== 'ios') return null
  const available = await Pedometer.isAvailableAsync()
  if (!available) return null
  const permission = await Pedometer.getPermissionsAsync()
  if (!permission.granted) return null
  const result = await Pedometer.getStepCountAsync(start, end)
  if (!result || typeof result.steps !== 'number') return null
  return Math.round(result.steps)
}

async function readHealthExtras(HK, start, end) {
  let sleepHours = snapshot.sleepHours
  let activeMinutes = snapshot.activeMinutes

  try {
    const energySamples = await HK.queryQuantitySamples(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      { from: start, to: end, unit: 'kcal' }
    )
    if (energySamples && energySamples.length > 0) {
      const totalCalories = Math.round(
        energySamples.reduce((sum, sample) => sum + sample.quantity, 0)
      )
      activeMinutes = Math.round(totalCalories / 10)
    }
  } catch (e) {
    console.log('active energy failed:', e.message)
  }

  try {
    const sleepStart = new Date()
    sleepStart.setDate(sleepStart.getDate() - 1)
    sleepStart.setHours(18, 0, 0, 0)
    const sleepSamples = await HK.queryCategorySamples(
      'HKCategoryTypeIdentifierSleepAnalysis',
      { from: sleepStart, to: end }
    )
    let totalSleepMs = 0
    if (sleepSamples && sleepSamples.length > 0) {
      sleepSamples.forEach((sample) => {
        if (sample.value === 1 || sample.value === 2) {
          const sleepFrom = new Date(sample.startDate).getTime()
          const sleepTo = new Date(sample.endDate).getTime()
          totalSleepMs += (sleepTo - sleepFrom)
        }
      })
    }
    sleepHours = parseFloat((totalSleepMs / (1000 * 60 * 60)).toFixed(1))
  } catch (e) {
    console.log('sleep read failed:', e.message)
  }

  return { sleepHours, activeMinutes }
}

function maybeCheckExercise(steps) {
  const today = localDayKey()
  if (steps <= 8000 || habitIds?.includes('exercise') || exerciseAlertDate === today) return
  exerciseAlertDate = today
  habitToggle?.('exercise')
  Alert.alert('Auto-checked', 'Exercise habit checked — 8,000 steps.')
}

async function refreshFromDevice({ requestPermission = false } = {}) {
  const today = localDayKey()
  if (snapshot.date !== today) {
    setSnapshot({
      date: today,
      steps: 0,
      sleepHours: 0,
      activeMinutes: 0,
      pendingSync: false,
    })
  }

  const saved = await readSaved()
  if (saved && snapshot.steps === 0 && saved.steps > 0) {
    setSnapshot({
      steps: saved.steps,
      sleepHours: saved.sleepHours,
      activeMinutes: saved.activeMinutes,
      pendingSync: saved.pendingSync,
      source: saved.source,
    })
  }

  const now = new Date()
  const start = startOfLocalDay(now)
  let deviceSteps = null
  let source = snapshot.source
  let sleepHours = snapshot.sleepHours
  let activeMinutes = snapshot.activeMinutes

  const HK = getHealthKit()
  const healthConnected = (await AsyncStorage.getItem(HEALTH_CONNECTED_KEY)) === 'true'
  if (HK && healthConnected) {
    try {
      deviceSteps = await readHealthKitSteps(HK, start, now)
      source = 'health'
      const extras = await readHealthExtras(HK, start, now)
      sleepHours = extras.sleepHours
      activeMinutes = extras.activeMinutes
    } catch (e) {
      console.log('healthkit steps failed:', e.message)
    }
  }

  if (deviceSteps == null) {
    try {
      if (requestPermission) {
        const current = await Pedometer.getPermissionsAsync()
        if (!current.granted) await Pedometer.requestPermissionsAsync()
      }
      const pedometerSteps = await readPedometerSteps(start, now)
      if (pedometerSteps != null) {
        deviceSteps = pedometerSteps
        source = 'pedometer'
      }
    } catch (e) {
      console.log('pedometer steps failed:', e.message)
    }
  }

  const keptSteps = saved?.steps || 0
  // Use the live device count when the read works. Keep the saved count if the
  // read fails or briefly returns less than what is already stored for today.
  const steps = deviceSteps == null
    ? Math.max(snapshot.steps, keptSteps)
    : Math.max(deviceSteps, keptSteps)

  const changed = steps !== snapshot.steps
    || sleepHours !== snapshot.sleepHours
    || activeMinutes !== snapshot.activeMinutes
    || source !== snapshot.source

  setSnapshot({
    date: today,
    steps,
    sleepHours,
    activeMinutes,
    source,
    connected: snapshot.connected || deviceSteps != null || healthConnected,
    pendingSync: changed || snapshot.pendingSync,
  })
  await persist()
  maybeCheckExercise(steps)
  if (snapshot.pendingSync) await syncToServer()
  return steps
}

async function startWatch() {
  if (Platform.OS !== 'ios') return
  try {
    const available = await Pedometer.isAvailableAsync()
    const permission = await Pedometer.getPermissionsAsync()
    if (!available || !permission.granted) return
    if (watchSub) {
      watchSub.remove()
      watchSub = null
    }
    const now = new Date()
    const todaySteps = await readPedometerSteps(startOfLocalDay(now), now)
    watchBaseline = typeof todaySteps === 'number' ? todaySteps : snapshot.steps
    watchSub = Pedometer.watchStepCount((result) => {
      const live = watchBaseline + (result?.steps || 0)
      if (live > snapshot.steps) {
        setSnapshot({ steps: live, source: snapshot.source || 'pedometer', pendingSync: true, connected: true })
        persist()
        maybeCheckExercise(live)
      }
      scheduleRefresh()
    })
  } catch (e) {
    console.log('pedometer watch failed:', e.message)
  }
}

function scheduleRefresh() {
  if (refreshTimer) return
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    refreshFromDevice().then(() => startWatch()).catch(() => {})
  }, 1500)
}

function startRetry() {
  if (retryTimer) return
  retryTimer = setInterval(() => {
    if (snapshot.pendingSync) syncToServer()
  }, 20000)
}

async function ensureStarted() {
  if (started) return
  started = true

  const saved = await readSaved()
  if (saved) {
    setSnapshot({
      steps: saved.steps,
      sleepHours: saved.sleepHours,
      activeMinutes: saved.activeMinutes,
      pendingSync: saved.pendingSync,
      source: saved.source,
      date: localDayKey(),
    })
  }

  const motion = await AsyncStorage.getItem(MOTION_CONNECTED_KEY)
  const health = await AsyncStorage.getItem(HEALTH_CONNECTED_KEY)
  if (motion === 'true' || (health === 'true' && getHealthKit())) {
    setSnapshot({ connected: true })
  }

  await refreshFromDevice({ requestPermission: true })
  await startWatch()
  startRetry()

  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      refreshFromDevice().then(() => startWatch()).catch(() => {})
    }
  })
}

export function useFitnessData(toggleHabit, todayHabits) {
  const [state, setState] = useState(snapshot)

  useEffect(() => {
    if (typeof toggleHabit === 'function') habitToggle = toggleHabit
    if (Array.isArray(todayHabits)) habitIds = todayHabits
  }, [toggleHabit, todayHabits])

  useEffect(() => {
    const listener = (next) => setState(next)
    listeners.add(listener)
    ensureStarted()
    return () => { listeners.delete(listener) }
  }, [])

  const connectFitness = async () => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      Alert.alert('Not supported', 'Step tracking needs a phone.')
      return
    }

    try {
      const permission = await Pedometer.requestPermissionsAsync()
      const available = await Pedometer.isAvailableAsync()
      if (permission.granted && available) {
        await AsyncStorage.setItem(MOTION_CONNECTED_KEY, 'true')
        setSnapshot({ connected: true })
      }

      const HK = getHealthKit()
      if (HK && Platform.OS === 'ios') {
        const healthAvailable = await HK.isHealthDataAvailable()
        if (healthAvailable) {
          await HK.requestAuthorization({
            toRead: [
              'HKQuantityTypeIdentifierStepCount',
              'HKQuantityTypeIdentifierActiveEnergyBurned',
              'HKQuantityTypeIdentifierHeartRate',
              'HKCategoryTypeIdentifierSleepAnalysis',
            ],
          })
          await AsyncStorage.setItem(HEALTH_CONNECTED_KEY, 'true')
          setSnapshot({ connected: true })
        }
      }

      if (!permission.granted && !HK) {
        Alert.alert(
          'Motion access needed',
          'Allow Motion & Fitness so Clarity can count today’s steps on this iPhone.'
        )
        return
      }

      await refreshFromDevice({ requestPermission: true })
      await startWatch()
      Alert.alert('Steps connected', 'Today’s steps will update on this phone and sync when the server is reachable.')
    } catch (e) {
      console.log('fitness connect error:', e.message)
      Alert.alert('Error', e.message)
    }
  }

  const fetchData = async () => {
    await refreshFromDevice({ requestPermission: true })
    await startWatch()
  }

  return {
    connected: state.connected,
    steps: state.steps,
    sleepHours: state.sleepHours,
    activeMinutes: state.activeMinutes,
    connectFitness,
    fetchData,
  }
}
