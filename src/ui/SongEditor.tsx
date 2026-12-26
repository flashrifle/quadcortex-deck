import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DeviceProfile } from '../devices/types.ts';
import { cueProblem, sceneLabel, type Cue, type Song } from '../setlist/show.ts';
import { OptionSelect } from './OptionSelect';
import { ArrowButton, BarButton, Label, colors } from './controls';

const NO_SCENE = -1;
const CHANNELS = Array.from({ length: 16 }, (_, i) => ({ value: i + 1, name: `채널 ${i + 1}` }));

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

type Props = {
  song: Song;
  profiles: readonly DeviceProfile[];
  /** 큐를 새로 넣을 때 고를 장비와 채널 (보통 지금 덱에서 쓰는 장비) */
  defaultCue: Cue;
  onSave: (song: Song) => void;
  onCancel: () => void;
};

/** 곡 하나 편집: 제목, 메모, 장비별 프리셋·씬 */
export function SongEditor({ song, profiles, defaultCue, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(song);
  const setCue = (i: number, cue: Cue) => setDraft({ ...draft, cues: draft.cues.map((c, j) => (j === i ? cue : c)) });
  const removeCue = (i: number) => setDraft({ ...draft, cues: draft.cues.filter((_, j) => j !== i) });
  const addCue = () => setDraft({ ...draft, cues: [...draft.cues, defaultCue] });
  const title = draft.title.trim();
  const hasProblem = draft.cues.some((c) => cueProblem(profiles, c) != null);

  return (
    <Modal visible animationType="slide" supportedOrientations={['portrait', 'landscape']} onRequestClose={onCancel}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <BarButton text="취소" label="편집 취소" onPress={onCancel} />
          <Label size={17} bold>곡 편집</Label>
          <BarButton
            text="저장"
            label={title === '' ? '제목을 넣어야 저장할 수 있습니다' : hasProblem ? '빨간 줄의 장비를 고치거나 빼야 저장할 수 있습니다' : '저장'}
            active={title !== '' && !hasProblem}
            onPress={() => title !== '' && !hasProblem && onSave({ ...draft, title, note: draft.note?.trim() || undefined })}
          />
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {hasProblem && (
            <Text style={styles.problem} accessibilityLiveRegion="polite">
              빨간 줄의 장비를 고치거나 빼야 저장할 수 있습니다
            </Text>
          )}
          <Field label="제목">
            <TextInput
              value={draft.title}
              onChangeText={(t) => setDraft({ ...draft, title: t })}
              placeholder="곡 제목"
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel="곡 제목"
            />
          </Field>
          <Field label="메모 (키, BPM 등)">
            <TextInput
              value={draft.note ?? ''}
              onChangeText={(t) => setDraft({ ...draft, note: t })}
              placeholder="예: E, 120"
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel="곡 메모"
            />
          </Field>

          {draft.cues.map((cue, i) => (
            <CueEditor key={i} cue={cue} profiles={profiles} onChange={(c) => setCue(i, c)} onRemove={() => removeCue(i)} />
          ))}
          <BarButton text="+ 장비 추가" label="이 곡에서 바꿀 장비 추가" onPress={addCue} style={styles.add} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

type CueProps = { cue: Cue; profiles: readonly DeviceProfile[]; onChange: (cue: Cue) => void; onRemove: () => void };

function CueEditor({ cue, profiles, onChange, onRemove }: CueProps) {
  const profile = profiles.find((p) => p.id === cue.deviceId);
  const problem = cueProblem(profiles, cue);
  const setlists = profile?.setlists;

  // 장비를 바꾸면 이전 장비의 세트리스트·씬 값은 의미가 없어 지운다
  const changeDevice = (deviceId: string) => {
    const next = profiles.find((p) => p.id === deviceId);
    onChange({ deviceId, channel: cue.channel, preset: clamp(cue.preset, (next?.presets.count ?? 1) - 1) });
  };

  const presetMax = (profile?.presets.count ?? 1) - 1;
  const perBank = profile?.presets.perBank ?? 1;
  // 장비가 목록에 없으면 범위를 모르므로 저장된 번호를 건드리지 않는다
  const stepPreset = (delta: number) => profile != null && onChange({ ...cue, preset: clamp(cue.preset + delta, presetMax) });

  const sceneOptions = profile?.scenes
    ? [{ value: NO_SCENE, name: '바꾸지 않음' }, ...Array.from({ length: profile.scenes.count }, (_, i) => ({ value: i, name: `씬 ${sceneLabel(profile, i)}` }))]
    : [];

  return (
    <View style={[styles.cue, problem != null && styles.cueProblem]}>
      <View style={styles.row}>
        <OptionSelect
          caption="DEV"
          title="장비"
          value={cue.deviceId}
          short={profile?.short ?? '?'}
          options={profiles.map((p) => ({ value: p.id, name: p.name }))}
          onChange={changeDevice}
        />
        <OptionSelect caption="CH" title="MIDI 채널" value={cue.channel} short={String(cue.channel)} options={CHANNELS} onChange={(channel) => onChange({ ...cue, channel })} />
        {setlists != null && (
          <OptionSelect
            caption="SET"
            title="본체 세트리스트"
            value={cue.setlist ?? setlists.initial}
            short={setlists.short(cue.setlist ?? setlists.initial)}
            options={Array.from({ length: setlists.count }, (_, i) => ({ value: i, name: setlists.name(i) }))}
            onChange={(setlist) => onChange({ ...cue, setlist })}
          />
        )}
        {profile != null && sceneOptions.length > 0 && (
          <OptionSelect
            caption="SCENE"
            title="불러온 뒤 고를 씬"
            value={cue.scene ?? NO_SCENE}
            short={cue.scene == null ? '—' : sceneLabel(profile, cue.scene)}
            options={sceneOptions}
            onChange={(scene) => onChange(scene === NO_SCENE ? withoutScene(cue) : { ...cue, scene })}
          />
        )}
        <View style={styles.spacer} />
        <BarButton text="삭제" label="이 장비 빼기" onPress={onRemove} />
      </View>

      <View style={styles.presetRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${perBank}칸 앞으로`} onPress={() => stepPreset(-perBank)} style={styles.bankStep}>
          <Label color={colors.muted} bold>«</Label>
        </Pressable>
        <ArrowButton direction="left" label="이전 프리셋" onPress={() => stepPreset(-1)} />
        <View style={styles.presetValue} accessible accessibilityLabel={`프리셋 ${profile?.presets.label(cue.preset) ?? cue.preset + 1}`}>
          <Label size={28} bold>{profile ? profile.presets.label(clamp(cue.preset, presetMax)) : String(cue.preset + 1)}</Label>
        </View>
        <ArrowButton direction="right" label="다음 프리셋" onPress={() => stepPreset(1)} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${perBank}칸 뒤로`} onPress={() => stepPreset(perBank)} style={styles.bankStep}>
          <Label color={colors.muted} bold>»</Label>
        </Pressable>
      </View>

      {problem != null && <Text style={styles.problem}>{problem}</Text>}
    </View>
  );
}

const withoutScene = ({ scene: _scene, ...rest }: Cue): Cue => rest;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  body: { padding: 16, gap: 14 },
  field: { gap: 6 },
  fieldLabel: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  input: { backgroundColor: colors.field, color: colors.text, fontSize: 18, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  cue: { backgroundColor: colors.panel, borderRadius: 12, borderWidth: 2, borderColor: colors.line, padding: 12, gap: 10 },
  cueProblem: { borderColor: colors.offline },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  spacer: { flex: 1 },
  presetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  presetValue: { minWidth: 96, alignItems: 'center' },
  bankStep: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  problem: { color: colors.offline, fontSize: 14, fontWeight: '600' },
  add: { alignSelf: 'flex-start', minHeight: 48 },
});
