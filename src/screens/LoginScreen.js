import { FontAwesome } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as AppleAuthentication from 'expo-apple-authentication'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { login } from '../utils/api'

// Google Sign-In uses TurboModuleRegistry.getEnforcing — crashes Expo Go if imported at top level.
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient

function getGoogleSignIn() {
  if (isExpoGo) return null
  try {
    return require('@react-native-google-signin/google-signin')
  } catch (e) {
    console.log('Google Sign-In unavailable:', e.message)
    return null
  }
}

async function getOrCreateUserId() {
  let uid = await AsyncStorage.getItem('user-id')
  if (uid && !uid.includes('-')) {
    await AsyncStorage.removeItem('user-id')
    await AsyncStorage.removeItem('auth-token')
    uid = null
  }
  if (!uid) {
    uid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0
      const v = c === 'x' ? r : (r & 0x3 | 0x8)
      return v.toString(16)
    })
    await AsyncStorage.setItem('user-id', uid)
  }
  return uid
}

export default function LoginScreen({ onLogin }) {
  const [loading, setLoading] = useState(false)

  const finishLogin = async (firstName, loginType) => {
    const userId = await getOrCreateUserId()
    const loggedIn = await login(userId, firstName, loginType)
    if (!loggedIn) {
      console.warn('server login failed; continuing locally as', loginType)
    }
    onLogin(firstName)
    return true
  }

  const handleAppleLogin = async () => {
    try {
      setLoading(true)
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      })
      const firstName = credential.fullName?.givenName || 'User'
      const email = credential.email || ''

      await AsyncStorage.setItem('user-name', firstName)
      await AsyncStorage.setItem('user-email', email)
      await AsyncStorage.setItem('login-type', 'apple')

      await finishLogin(firstName, 'apple')
    } catch (e) {
      if (e.code !== 'ERR_REQUEST_CANCELED') {
        Alert.alert('Error', 'Apple login failed. Try again.')
      }
    }
    setLoading(false)
  }

  const handleGoogleLogin = async () => {
    const gsi = getGoogleSignIn()
    if (!gsi) {
      Alert.alert(
        'Needs a development build',
        'Google Sign-In is not available in Expo Go. Use Apple, Continue as guest, or build a dev client.'
      )
      return
    }

    const { GoogleSignin, statusCodes } = gsi
    try {
      setLoading(true)
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      GoogleSignin.configure({
        iosClientId: '979514312077-9pfv6i8rb2nj63qtfanq155qde3mfisc.apps.googleusercontent.com',
      })
      await GoogleSignin.hasPlayServices()
      const result = await GoogleSignin.signIn()

      if (result.type === 'cancelled' || result.data === null) {
        setLoading(false)
        return
      }

      const user = result.data?.user || result.user || {}
      const firstName = user.givenName || user.name || user.displayName || 'User'
      const email = user.email || ''
      const photo = user.photo || user.photoURL || null

      await AsyncStorage.setItem('user-name', firstName)
      await AsyncStorage.setItem('user-email', email)
      await AsyncStorage.setItem('login-type', 'google')
      if (photo) {
        await AsyncStorage.setItem('google-photo', photo)
        await AsyncStorage.setItem('avatar-uri', photo)
        await AsyncStorage.setItem('avatar-type', 'custom')
      }

      await finishLogin(firstName, 'google')
    } catch (e) {
      if (e.code === statusCodes?.SIGN_IN_CANCELLED) {
        setLoading(false)
        return
      } else if (e.code === statusCodes?.IN_PROGRESS) {
        Alert.alert('Error', 'Sign in already in progress')
      } else {
        Alert.alert('Error', 'Google login failed: ' + e.message)
      }
    }
    setLoading(false)
  }

  const handleGuestLogin = async () => {
    try {
      setLoading(true)
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      const firstName = 'Guest'
      await AsyncStorage.setItem('user-name', firstName)
      await AsyncStorage.setItem('login-type', 'guest')
      await finishLogin(firstName, 'guest')
    } catch (e) {
      Alert.alert('Error', 'Could not continue as guest.')
    }
    setLoading(false)
  }

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.logoSection}>
          <View style={styles.logoMark}>
            <Text style={styles.logoIcon}>✦</Text>
          </View>
          <Text style={styles.appName}>CLARITY</Text>
          <Text style={styles.tagline}>Your daily mental clarity coach</Text>
        </View>

        <View style={styles.buttons}>
          <TouchableOpacity
            onPress={handleGuestLogin}
            style={styles.guestBtn}
            activeOpacity={0.85}
            disabled={loading}
          >
            <Text style={styles.guestBtnText}>{loading ? 'Starting…' : 'Continue as guest'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleAppleLogin}
            style={styles.whitePillBtn}
            activeOpacity={0.85}
            disabled={loading}
          >
            <FontAwesome name='apple' size={22} color='#000' />
            <Text style={styles.btnText}>Continue with Apple</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleGoogleLogin}
            style={[styles.whitePillBtn, loading && { opacity: 0.7 }]}
            activeOpacity={0.85}
            disabled={loading}
          >
            <Text style={styles.googleIcon}>G</Text>
            <Text style={styles.btnText}>
              {loading ? 'Signing in...' : 'Continue with Google'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.terms}>
            Guest works offline. Apple and Google still try the server, then continue locally if it is unreachable.
          </Text>
        </View>
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#12121a' },
  safe: { flex: 1, paddingHorizontal: 28, justifyContent: 'space-between' },
  logoSection: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  logoMark: {
    width: 90,
    height: 90,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    backgroundColor: '#7c3aed',
  },
  logoIcon: { fontSize: 38, color: '#fff' },
  appName: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: 8,
    color: '#fff',
    marginBottom: 10,
  },
  tagline: { fontSize: 15, color: 'rgba(255,255,255,0.9)', fontWeight: '500' },
  buttons: { paddingBottom: 30 },
  guestBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#a78bfa',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  guestBtnText: { fontSize: 17, fontWeight: '800', color: '#0a0a12' },
  whitePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 30,
    height: 56,
    marginBottom: 12
  },
  googleIcon: { fontSize: 22, fontWeight: '700', color: '#4285f4' },
  btnText: { fontSize: 16, fontWeight: '600', color: '#000' },
  terms: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 16,
    marginBottom: 12,
  },
})
