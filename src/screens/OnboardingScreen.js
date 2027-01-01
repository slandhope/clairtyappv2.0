import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import CoachProfileForm from '../components/CoachProfileForm'
import { markCoachProfilePrompted } from '../utils/coachProfile'

const slides = [
  {
    emoji: '🧠',
    title: 'Welcome to Clarity',
    subtitle: 'Your daily mental clarity coach.',
    desc: 'Track 7 science-backed habits every day and see your clarity score improve over time.',
  },
  {
    emoji: '🔥',
    title: 'Build your streak',
    subtitle: 'Consistency is everything.',
    desc: 'Check in daily to build your streak. Miss a day and your logo gets sad. Hit milestones and celebrate.',
  },
  {
    emoji: '✨',
    title: 'Meet your AI coach',
    subtitle: 'Science-grounded, never preachy.',
    desc: 'Complete your habits to unlock your personal AI coach. Ask it anything about your mental clarity.',
  },
]

export default function OnboardingScreen({ onDone, profileOnly = false }) {
  const [index, setIndex] = useState(0)
  const [showProfile, setShowProfile] = useState(profileOnly)
  const slide = slides[index]
  const last = index === slides.length - 1

  const finish = async () => {
    await AsyncStorage.setItem('onboarding-done', 'yes')
    await markCoachProfilePrompted()
    onDone()
  }

  const handleNext = async () => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    } catch (_) {}
    if (!last) {
      setIndex(index + 1)
      return
    }
    setShowProfile(true)
  }

  const handleSkipProfile = async () => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    } catch (_) {}
    await finish()
  }

  const handleSavedProfile = async () => {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (_) {}
    await finish()
  }

  if (showProfile) {
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.profileScroll} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
              <Text style={styles.profileKicker}>CLARITY</Text>
              <Text style={styles.profileTitle}>Help Coach know you</Text>
              <Text style={styles.profileDesc}>
                Height, weight, sex, age, and activity help Coach give more useful plans. This stays on this device. You can skip and edit it later in Settings. This is not medical advice.
              </Text>
              <CoachProfileForm onSaved={handleSavedProfile} saveLabel='Save and continue' />
              <Pressable onPress={handleSkipProfile} style={styles.skipBtn} accessibilityRole='button'>
                <Text style={styles.skipText}>Skip for now</Text>
              </Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.body}>
          <Text style={styles.emoji}>{slide.emoji}</Text>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.sub}>{slide.subtitle}</Text>
          <Text style={styles.desc}>{slide.desc}</Text>
          <View style={styles.dots}>
            {slides.map((_, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
        </View>

        <Pressable onPress={handleNext} style={styles.btn} accessibilityRole='button'>
          <Text style={styles.btnText}>{last ? 'Continue →' : 'Next →'}</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#12121a',
  },
  safe: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'space-between',
    paddingBottom: 36,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1c1c28',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 24,
    marginVertical: 16,
  },
  emoji: { fontSize: 64, marginBottom: 20 },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 10,
  },
  sub: {
    fontSize: 14,
    color: '#c4b5fd',
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 14,
  },
  desc: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    lineHeight: 22,
  },
  dots: { flexDirection: 'row', gap: 8, marginTop: 28 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#333' },
  dotActive: { width: 20, backgroundColor: '#a78bfa' },
  btn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#a78bfa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    color: '#0a0a12',
    fontSize: 17,
    fontWeight: '800',
  },
  profileScroll: { paddingBottom: 24 },
  profileKicker: { color: '#c4b5fd', fontWeight: '800', letterSpacing: 2, marginTop: 8, marginBottom: 8 },
  profileTitle: { color: '#fff', fontSize: 28, fontWeight: '800', marginBottom: 8 },
  profileDesc: { color: 'rgba(255,255,255,0.65)', fontSize: 14, lineHeight: 21, marginBottom: 8 },
  skipBtn: { marginTop: 16, alignItems: 'center', paddingVertical: 12 },
  skipText: { color: 'rgba(255,255,255,0.7)', fontWeight: '700', fontSize: 15 },
})
