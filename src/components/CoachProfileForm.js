import { useEffect, useState } from 'react'
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import {
  ACTIVITY_OPTIONS,
  SEX_OPTIONS,
  emptyCoachProfile,
  loadCoachProfile,
  saveCoachProfile,
} from '../utils/coachProfile'

function Chip({ label, selected, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, selected && styles.chipOn]} activeOpacity={0.8}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  )
}

export default function CoachProfileForm({ onSaved, saveLabel = 'Save details' }) {
  const [profile, setProfile] = useState(emptyCoachProfile())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadCoachProfile().then(setProfile)
  }, [])

  const setField = (key, value) => setProfile((prev) => ({ ...prev, [key]: value }))

  const handleSave = async () => {
    setSaving(true)
    const saved = await saveCoachProfile(profile)
    setProfile(saved)
    setSaving(false)
    onSaved?.(saved)
  }

  return (
    <View>
      <Text style={styles.label}>AGE</Text>
      <TextInput
        style={styles.input}
        value={String(profile.age || '')}
        onChangeText={(value) => setField('age', value.replace(/[^0-9]/g, ''))}
        keyboardType='number-pad'
        placeholder='Years'
        placeholderTextColor='rgba(255,255,255,0.3)'
      />

      <Text style={styles.label}>SEX</Text>
      <View style={styles.row}>
        {SEX_OPTIONS.map((option) => (
          <Chip key={option.id} label={option.label} selected={profile.sex === option.id} onPress={() => setField('sex', option.id)} />
        ))}
      </View>

      <Text style={styles.label}>HEIGHT</Text>
      <View style={styles.row}>
        <Chip label='cm' selected={profile.heightUnit !== 'ft'} onPress={() => setField('heightUnit', 'cm')} />
        <Chip label='ft / in' selected={profile.heightUnit === 'ft'} onPress={() => setField('heightUnit', 'ft')} />
      </View>
      {profile.heightUnit === 'ft' ? (
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.half]}
            value={String(profile.heightFt || '')}
            onChangeText={(value) => setField('heightFt', value.replace(/[^0-9]/g, ''))}
            keyboardType='number-pad'
            placeholder='Feet'
            placeholderTextColor='rgba(255,255,255,0.3)'
          />
          <TextInput
            style={[styles.input, styles.half]}
            value={String(profile.heightIn || '')}
            onChangeText={(value) => setField('heightIn', value.replace(/[^0-9.]/g, ''))}
            keyboardType='decimal-pad'
            placeholder='Inches'
            placeholderTextColor='rgba(255,255,255,0.3)'
          />
        </View>
      ) : (
        <TextInput
          style={styles.input}
          value={String(profile.heightCm || '')}
          onChangeText={(value) => setField('heightCm', value.replace(/[^0-9.]/g, ''))}
          keyboardType='decimal-pad'
          placeholder='Centimetres'
          placeholderTextColor='rgba(255,255,255,0.3)'
        />
      )}

      <Text style={styles.label}>WEIGHT</Text>
      <View style={styles.row}>
        <Chip label='kg' selected={profile.weightUnit !== 'lb'} onPress={() => setField('weightUnit', 'kg')} />
        <Chip label='lb' selected={profile.weightUnit === 'lb'} onPress={() => setField('weightUnit', 'lb')} />
      </View>
      <TextInput
        style={styles.input}
        value={String(profile.weight || '')}
        onChangeText={(value) => setField('weight', value.replace(/[^0-9.]/g, ''))}
        keyboardType='decimal-pad'
        placeholder={profile.weightUnit === 'lb' ? 'Pounds' : 'Kilograms'}
        placeholderTextColor='rgba(255,255,255,0.3)'
      />

      <Text style={styles.label}>ACTIVITY</Text>
      <View style={styles.row}>
        {ACTIVITY_OPTIONS.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            selected={profile.activityLevel === option.id}
            onPress={() => setField('activityLevel', option.id)}
          />
        ))}
      </View>

      <TouchableOpacity onPress={handleSave} style={styles.saveBtn} disabled={saving}>
        <Text style={styles.saveText}>{saving ? 'Saving…' : saveLabel}</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  label: { color: 'rgba(255,255,255,0.5)', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginTop: 14, marginBottom: 8 },
  input: { backgroundColor: 'rgba(255,255,255,0.08)', color: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, marginBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  half: { flex: 1 },
  chip: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', paddingVertical: 8, paddingHorizontal: 10 },
  chipOn: { borderColor: '#a78bfa', backgroundColor: 'rgba(167,139,250,0.18)' },
  chipText: { color: 'rgba(255,255,255,0.8)', fontWeight: '600', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  saveBtn: { marginTop: 18, height: 52, borderRadius: 16, backgroundColor: '#a78bfa', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#0a0a12', fontSize: 16, fontWeight: '800' },
})
