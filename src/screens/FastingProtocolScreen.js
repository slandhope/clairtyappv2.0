import { Feather } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import * as Haptics from 'expo-haptics'
import { useMemo, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import GlassCard from '../components/GlassCard'
import WallpaperScreen from '../components/WallpaperScreen'
import {
  COMING_SOON_TRACKS,
  EXTENDED_DISCLAIMER,
  MEDICAL_DISCLAIMER,
  PROTOCOL_NOTES,
  PROTOCOL_SOURCES,
  PROTOCOL_VARIANTS,
  formatWhen,
  protocolChecklist,
} from '../constants/fasting'
import { useTheme } from '../hooks/useTheme'

const LOG_FIELDS = [
  { key: 'start', label: 'Start date / time' },
  { key: 'waterEnd', label: 'End of water phase' },
  { key: 'brothEnd', label: 'End of broth / refeed start' },
  { key: 'lowestWeight', label: 'Lowest scale weight (optional)' },
  { key: 'weightAfter', label: 'Weight 7 days after refeed (optional)' },
  { key: 'clarityPeak', label: 'Clearest hour' },
  { key: 'worstHour', label: 'Hardest hour, and why' },
  { key: 'training', label: 'Training during the fast' },
  { key: 'sleep', label: 'Sleep notes' },
  { key: 'notes', label: 'Adjustments for next cycle' },
]

export default function FastingProtocolScreen({ fasting, wallpaper }) {
  const navigation = useNavigation()
  const { accent } = useTheme()
  const [openNote, setOpenNote] = useState(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const variant = PROTOCOL_VARIANTS.find((v) => v.id === fasting.protocol.variantId) || PROTOCOL_VARIANTS[1]
  const sections = useMemo(() => protocolChecklist(variant), [variant])
  const totalItems = sections.reduce((n, s) => n + s.items.length, 0)
  const doneItems = sections.reduce((n, s) => n + s.items.filter((_, i) => fasting.protocol.checked[`${s.id}-${i}`]).length, 0)

  const pickVariant = (id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    fasting.setProtocolVariant(id)
  }

  const toggle = (id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    fasting.toggleProtocolItem(id)
  }

  const archive = () => setConfirmArchive(true)

  return (
    <WallpaperScreen wallpaper={wallpaper}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Feather name='arrow-left' size={16} color='#fff' />
            <Text style={styles.backText}>Back to timer</Text>
          </TouchableOpacity>

          <Text style={styles.kicker}>LONGEVITY PROTOCOL</Text>
          <Text style={styles.title}>Pick a variant. Run the checklist.</Text>
          <Text style={styles.sub}>
            A water-plus-broth cycle for healthy adults who already handle daily fasting. Goal: a planned multi-day window with a slow refeed, not a contest.
          </Text>

          <GlassCard>
            <Text style={styles.warnTitle}>Read this first</Text>
            <Text style={styles.warn}>{MEDICAL_DISCLAIMER}</Text>
            <Text style={[styles.warn, { marginTop: 8 }]}>{EXTENDED_DISCLAIMER}</Text>
            <Text style={[styles.warn, { marginTop: 8 }]}>
              Clarity is not a clinic. This checklist is original educational copy, not a personal protocol from any other site or PDF.
            </Text>
          </GlassCard>

          <Text style={styles.sectionLabel}>OTHER TRACKS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trackRow}>
            <View style={[styles.trackCard, { borderColor: accent.primary }]}>
              <Text style={styles.trackTitle}>Longevity</Text>
              <Text style={styles.trackSub}>Available now</Text>
            </View>
            {COMING_SOON_TRACKS.map((track) => (
              <View key={track.id} style={styles.trackCard}>
                <Text style={styles.trackTitle}>{track.title}</Text>
                <Text style={styles.trackSub}>Coming soon</Text>
              </View>
            ))}
          </ScrollView>

          <Text style={styles.sectionLabel}>STEP 1 · VARIANT</Text>
          {PROTOCOL_VARIANTS.map((item) => {
            const selected = item.id === variant.id
            return (
              <TouchableOpacity key={item.id} onPress={() => pickVariant(item.id)}>
                <GlassCard style={selected ? { borderColor: accent.primary, borderWidth: 1 } : null}>
                  <View style={styles.variantHead}>
                    <Text style={styles.variantName}>{item.name}</Text>
                    {item.isDefault ? <Text style={[styles.defaultTag, { color: accent.primary }]}>DEFAULT</Text> : null}
                  </View>
                  <Text style={styles.variantLabel}>{item.label} · {item.days}</Text>
                  <Text style={styles.sub}>{item.summary}</Text>
                </GlassCard>
              </TouchableOpacity>
            )
          })}

          <GlassCard>
            <Text style={styles.cardTitle}>You picked {variant.name} · {variant.label}</Text>
            <Text style={styles.sub}>
              {variant.waterHours}h water, then {variant.brothHours}h broth. Total fasted window about {variant.waterHours + variant.brothHours} hours, plus refeed days.
            </Text>
            <Text style={[styles.sub, { marginTop: 8 }]}>
              Checklist progress: {doneItems}/{totalItems}
              {fasting.protocol.startedAt ? ` · cycle started ${formatWhen(fasting.protocol.startedAt)}` : ''}
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: accent.primary }]} onPress={fasting.startProtocolCycle}>
                <Text style={styles.btnText}>Start cycle</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnGhost} onPress={fasting.resetProtocolChecks}>
                <Text style={styles.btnText}>Reset ticks</Text>
              </TouchableOpacity>
            </View>
          </GlassCard>

          <Text style={styles.sectionLabel}>STEP 2 · CHECKLIST BY PHASE</Text>
          {sections.map((section) => {
            const done = section.items.filter((_, i) => fasting.protocol.checked[`${section.id}-${i}`]).length
            return (
              <GlassCard key={section.id}>
                <View style={styles.variantHead}>
                  <Text style={styles.cardTitle}>{section.title}</Text>
                  <Text style={styles.sub}>{done}/{section.items.length}</Text>
                </View>
                {section.items.map((item, i) => {
                  const id = `${section.id}-${i}`
                  const on = !!fasting.protocol.checked[id]
                  return (
                    <TouchableOpacity key={id} style={styles.checkRow} onPress={() => toggle(id)}>
                      <View style={[styles.box, on && { backgroundColor: accent.primary, borderColor: accent.primary }]}>
                        {on ? <Feather name='check' size={12} color='#fff' /> : null}
                      </View>
                      <Text style={[styles.checkText, on && styles.checkDone]}>{item}</Text>
                    </TouchableOpacity>
                  )
                })}
              </GlassCard>
            )
          })}

          <Text style={styles.sectionLabel}>CYCLE LOG</Text>
          <GlassCard>
            {LOG_FIELDS.map((field) => (
              <View key={field.key} style={{ marginBottom: 10 }}>
                <Text style={styles.fieldLabel}>{field.label}</Text>
                <TextInput
                  value={fasting.protocol.log[field.key]}
                  onChangeText={(v) => fasting.setProtocolLogField(field.key, v)}
                  placeholder='Optional'
                  placeholderTextColor='rgba(255,255,255,0.3)'
                  style={styles.input}
                />
              </View>
            ))}
            <TouchableOpacity style={[styles.btn, { backgroundColor: accent.primary }]} onPress={archive}>
              <Text style={styles.btnText}>Archive cycle</Text>
            </TouchableOpacity>
          </GlassCard>

          {!!fasting.protocol.archived?.length && (
            <GlassCard>
              <Text style={styles.cardTitle}>Archived cycles</Text>
              {fasting.protocol.archived.map((entry) => (
                <Text key={entry.id} style={styles.sub}>
                  Variant {entry.variantId} · {formatWhen(entry.archivedAt)}
                </Text>
              ))}
            </GlassCard>
          )}

          <Text style={styles.sectionLabel}>NOTES</Text>
          {PROTOCOL_NOTES.map((note) => (
            <TouchableOpacity key={note.title} onPress={() => setOpenNote(openNote === note.title ? null : note.title)}>
              <GlassCard>
                <View style={styles.variantHead}>
                  <Text style={styles.cardTitle}>{note.title}</Text>
                  <Feather name={openNote === note.title ? 'chevron-up' : 'chevron-down'} size={16} color='rgba(255,255,255,0.5)' />
                </View>
                {openNote === note.title ? <Text style={styles.sub}>{note.body}</Text> : null}
              </GlassCard>
            </TouchableOpacity>
          ))}

          <GlassCard>
            <Text style={styles.cardTitle}>Sources for general claims</Text>
            <Text style={styles.sub}>These papers discuss fasting physiology. They are not endorsements of this checklist.</Text>
            {PROTOCOL_SOURCES.map((src) => (
              <Text key={src} style={[styles.sub, { marginTop: 8 }]}>• {src}</Text>
            ))}
          </GlassCard>

          <GlassCard>
            <Text style={styles.cardTitle}>Coming soon tracks</Text>
            {COMING_SOON_TRACKS.map((track) => (
              <Text key={track.id} style={[styles.sub, { marginTop: 8 }]}>
                {track.title}: {track.blurb}
              </Text>
            ))}
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
      <Modal visible={confirmArchive} transparent animationType='fade' onRequestClose={() => setConfirmArchive(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Archive this cycle?</Text>
            <Text style={styles.sub}>Checklist ticks and the cycle log will be saved, then cleared for a new cycle.</Text>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: accent.primary, marginTop: 12 }]}
              onPress={() => {
                fasting.archiveProtocolCycle()
                setConfirmArchive(false)
              }}
            >
              <Text style={styles.btnText}>Archive</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setConfirmArchive(false)} style={{ marginTop: 10 }}>
              <Text style={[styles.sub, { textAlign: 'center' }]}>Cancel</Text>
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
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 4 },
  sub: { color: 'rgba(255,255,255,0.62)', marginTop: 6, lineHeight: 20, fontSize: 13 },
  warnTitle: { color: '#fff', fontWeight: '800', marginBottom: 6 },
  warn: { color: 'rgba(255,255,255,0.8)', lineHeight: 20, fontSize: 13 },
  sectionLabel: { color: 'rgba(255,255,255,0.45)', letterSpacing: 1.4, fontSize: 11, fontWeight: '700', marginBottom: 8, marginTop: 8 },
  trackRow: { gap: 8, paddingBottom: 8 },
  trackCard: { width: 140, borderRadius: 14, padding: 12, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  trackTitle: { color: '#fff', fontWeight: '700' },
  trackSub: { color: 'rgba(255,255,255,0.5)', marginTop: 4, fontSize: 12 },
  variantHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  variantName: { color: '#fff', fontWeight: '700', fontSize: 16 },
  variantLabel: { color: '#fff', marginTop: 4, fontWeight: '600' },
  defaultTag: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  cardTitle: { color: '#fff', fontWeight: '700', fontSize: 15, marginBottom: 4, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  btn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  btnText: { color: '#fff', fontWeight: '700' },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 10 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkText: { color: 'rgba(255,255,255,0.85)', flex: 1, lineHeight: 20 },
  checkDone: { color: 'rgba(255,255,255,0.45)', textDecorationLine: 'line-through' },
  fieldLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginBottom: 4 },
  input: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', color: '#fff', paddingHorizontal: 10, paddingVertical: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#161622', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
})
