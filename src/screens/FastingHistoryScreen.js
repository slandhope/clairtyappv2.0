import { Feather } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Modal, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import GlassCard from '../components/GlassCard'
import WallpaperScreen from '../components/WallpaperScreen'
import { formatHoursLabel, formatWhen } from '../constants/fasting'
import { useTheme } from '../hooks/useTheme'

export default function FastingHistoryScreen({ fasting, wallpaper }) {
  const navigation = useNavigation()
  const { accent } = useTheme()
  const [importText, setImportText] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [notice, setNotice] = useState('')

  const exportJson = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    try {
      await Share.share({
        message: JSON.stringify(fasting.exportPayload, null, 2),
        title: 'Clarity fasting history',
      })
    } catch (_e) {
      setNotice('Could not share the history file.')
    }
  }

  const applyImport = () => {
    try {
      const parsed = JSON.parse(importText)
      fasting.importHistory(parsed)
      setShowImport(false)
      setImportText('')
      setNotice('Fasting history was restored on this device.')
    } catch (_e) {
      setNotice('Paste valid JSON exported from Clarity Fast.')
    }
  }

  return (
    <WallpaperScreen wallpaper={wallpaper}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Feather name='arrow-left' size={16} color='#fff' />
            <Text style={styles.backText}>Back to timer</Text>
          </TouchableOpacity>
          <Text style={styles.kicker}>TRACK</Text>
          <Text style={styles.title}>Compare your fasts</Text>
          <Text style={styles.sub}>Every ended fast is saved on this device. Nothing is uploaded.</Text>
          {!!notice && <Text style={[styles.sub, { color: '#fbbf24' }]}>{notice}</Text>}

          <View style={styles.statsGrid}>
            <GlassCard style={styles.statCard} padding={14}>
              <Text style={styles.statLabel}>COMPLETED</Text>
              <Text style={styles.statVal}>{fasting.stats.count}</Text>
            </GlassCard>
            <GlassCard style={styles.statCard} padding={14}>
              <Text style={styles.statLabel}>TOTAL HOURS</Text>
              <Text style={styles.statVal}>{formatHoursLabel(fasting.stats.totalHours)}</Text>
            </GlassCard>
            <GlassCard style={styles.statCard} padding={14}>
              <Text style={styles.statLabel}>LONGEST</Text>
              <Text style={styles.statVal}>{formatHoursLabel(fasting.stats.longestHours)}</Text>
            </GlassCard>
            <GlassCard style={styles.statCard} padding={14}>
              <Text style={styles.statLabel}>LAST 30 DAYS</Text>
              <Text style={styles.statVal}>{fasting.stats.lastMonth}</Text>
            </GlassCard>
          </View>

          {!fasting.history.length ? (
            <GlassCard>
              <Text style={styles.empty}>No completed fasts yet. Start one from the Fast tab, then end it to log the time.</Text>
            </GlassCard>
          ) : (
            fasting.history.map((item) => (
              <GlassCard key={item.id}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{formatHoursLabel(item.hours)} · goal {item.goalHours}h</Text>
                    <Text style={styles.itemSub}>{formatWhen(item.startedAt)} → {formatWhen(item.endedAt)}</Text>
                    <Text style={[styles.badge, { color: item.metGoal ? '#34d399' : '#fbbf24' }]}>
                      {item.metGoal ? 'Goal reached' : 'Ended early'}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setPendingDelete(item)}>
                    <Feather name='trash-2' size={16} color='rgba(255,255,255,0.55)' />
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ))
          )}

          <GlassCard>
            <Text style={styles.cardTitle}>Your data</Text>
            <Text style={styles.itemSub}>Export a JSON copy, or paste a previous export to restore it on this phone.</Text>
            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: accent.primary }]} onPress={exportJson}>
                <Text style={styles.btnText}>Export JSON</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnGhost} onPress={() => setShowImport(!showImport)}>
                <Text style={styles.btnText}>Import JSON</Text>
              </TouchableOpacity>
            </View>
            {showImport && (
              <View>
                <TextInput
                  value={importText}
                  onChangeText={setImportText}
                  placeholder='Paste JSON here'
                  placeholderTextColor='rgba(255,255,255,0.35)'
                  multiline
                  style={styles.importBox}
                />
                <TouchableOpacity style={[styles.btn, { backgroundColor: accent.primary, marginTop: 8 }]} onPress={applyImport}>
                  <Text style={styles.btnText}>Restore from paste</Text>
                </TouchableOpacity>
              </View>
            )}
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
      <Modal visible={!!pendingDelete} transparent animationType='fade' onRequestClose={() => setPendingDelete(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Delete this fast?</Text>
            {pendingDelete ? (
              <Text style={styles.itemSub}>{formatHoursLabel(pendingDelete.hours)} on {formatWhen(pendingDelete.endedAt)}</Text>
            ) : null}
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: '#fb7185', marginTop: 12 }]}
              onPress={() => {
                fasting.deleteHistoryItem(pendingDelete.id)
                setPendingDelete(null)
              }}
            >
              <Text style={styles.btnText}>Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setPendingDelete(null)} style={{ marginTop: 10 }}>
              <Text style={[styles.itemSub, { textAlign: 'center' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </WallpaperScreen>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 12 },
  backText: { color: '#fff', fontWeight: '600' },
  kicker: { color: 'rgba(255,255,255,0.5)', letterSpacing: 2, fontSize: 11, fontWeight: '700' },
  title: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 4 },
  sub: { color: 'rgba(255,255,255,0.6)', marginTop: 6, marginBottom: 16, lineHeight: 20 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: { width: '48%', marginBottom: 8 },
  statLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 10, letterSpacing: 0.6 },
  statVal: { color: '#fff', fontSize: 20, fontWeight: '700', marginTop: 6 },
  empty: { color: 'rgba(255,255,255,0.75)', lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemTitle: { color: '#fff', fontWeight: '700', fontSize: 15 },
  itemSub: { color: 'rgba(255,255,255,0.55)', marginTop: 4, fontSize: 12, lineHeight: 18 },
  badge: { marginTop: 6, fontWeight: '700', fontSize: 12 },
  cardTitle: { color: '#fff', fontWeight: '700', fontSize: 16, marginBottom: 6 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  btnText: { color: '#fff', fontWeight: '700' },
  importBox: { marginTop: 12, minHeight: 120, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', color: '#fff', padding: 10, textAlignVertical: 'top' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#161622', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
})
