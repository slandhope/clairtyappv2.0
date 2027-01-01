import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

const IDS = {
  habits: 'clarity-habits-reminder',
  water: 'clarity-water-reminder',
  fast: 'clarity-fast-reminder',
}

export const EXPO_GO_REMINDER_NOTE =
  'Expo Go can show these local reminders on this phone after notification permission is allowed. They are scheduled on the device. If Expo Go is closed, iOS may delay or skip a reminder.'

async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  const asked = await Notifications.requestPermissionsAsync()
  return !!asked.granted
}

async function cancelKnown() {
  await Promise.all(Object.values(IDS).map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})))
}

export async function refreshLocalReminders({ fasting, habitHour } = {}) {
  const granted = await ensurePermission()
  if (!granted) return false

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: 4,
    })
  }

  const savedHour = Number(await AsyncStorage.getItem('reminder-hour'))
  const hour = Number.isFinite(habitHour) ? habitHour : (Number.isFinite(savedHour) ? savedHour : 20)
  const fastHour = Number.isFinite(fasting?.plannedStartHour) ? fasting.plannedStartHour : 20
  const fastMinute = Number.isFinite(fasting?.plannedStartMinute) ? fasting.plannedStartMinute : 0

  await cancelKnown()

  await Notifications.scheduleNotificationAsync({
    identifier: IDS.habits,
    content: {
      title: 'Today’s habits',
      body: 'Check today’s Clarity habits before the day ends.',
      sound: true,
    },
    trigger: { hour, minute: 0, repeats: true },
  })

  await Notifications.scheduleNotificationAsync({
    identifier: IDS.water,
    content: {
      title: 'Water check',
      body: fasting?.active
        ? 'You are fasting. Water is fine. Log a glass on Home.'
        : 'Log water on Home and keep sipping through the day.',
      sound: true,
    },
    trigger: { hour: 11, minute: 0, repeats: true },
  })

  await Notifications.scheduleNotificationAsync({
    identifier: IDS.fast,
    content: {
      title: 'Fast start',
      body: fasting?.active
        ? 'Your fast is already running. Open Fast to see the timer.'
        : 'Your planned fast window is starting. Open Fast when you are ready.',
      sound: true,
    },
    trigger: { hour: fastHour, minute: fastMinute, repeats: true },
  })

  return true
}
