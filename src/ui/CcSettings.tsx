import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { FractalCcMap } from '../devices';
import { colors } from './controls';

// CC#0 은 뱅크 선택이라 쓰지 못한다
const MIN_CC = 1;
const MAX_CC = 127;

const FIELDS: { key: keyof FractalCcMap; name: string }[] = [
  { key: 'scene', name: '씬 선택' },
  { key: 'tuner', name: '튜너' },
  { key: 'tap', name: '탭 템포' },
];

const clampCc = (value: number) => Math.min(MAX_CC, Math.max(MIN_CC, value));

type Props = {
  value: FractalCcMap;
  note?: string;
  onChange: (next: FractalCcMap) => void;
};

function Stepper({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Text style={styles.stepText}>{text}</Text>
    </Pressable>
  );
}

/** 본체 SETUP > MIDI/Remote 에서 정한 CC 번호를 앱에 똑같이 넣는 화면 */
export function CcSettings({ value, note, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const shift = (key: keyof FractalCcMap, delta: number) => onChange({ ...value, [key]: clampCc(value[key] + delta) });
  const duplicates = new Set(FIELDS.map((f) => value[f.key])).size !== FIELDS.length;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="CC 번호 설정"
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.caption}>CC</Text>
        <Text style={styles.triggerValue}>설정</Text>
      </Pressable>

      <Modal visible={isOpen} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setIsOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setIsOpen(false)} accessibilityRole="button" accessibilityLabel="닫기">
          <Pressable style={styles.sheet} onPress={() => {}} accessible={false}>
            <Text style={styles.title}>CC 번호</Text>
            <Text style={styles.help}>본체 SETUP › MIDI/Remote 에 지정한 번호와 같게 맞추세요.</Text>
            {FIELDS.map(({ key, name }) => (
              <View key={key} style={styles.row}>
                <Text style={styles.name}>{name}</Text>
                <Stepper text="−10" label={`${name} 10 내리기`} onPress={() => shift(key, -10)} />
                <Stepper text="−" label={`${name} 1 내리기`} onPress={() => shift(key, -1)} />
                <Text style={styles.value} accessibilityLabel={`${name} CC ${value[key]}`}>
                  {value[key]}
                </Text>
                <Stepper text="+" label={`${name} 1 올리기`} onPress={() => shift(key, 1)} />
                <Stepper text="+10" label={`${name} 10 올리기`} onPress={() => shift(key, 10)} />
              </View>
            ))}
            {duplicates && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.warning}>같은 번호가 두 번 쓰였습니다. 본체에서도 서로 다른 번호여야 합니다.</Text>}
            {note != null && <Text style={styles.help}>{note}</Text>}
            <Pressable accessibilityRole="button" onPress={() => setIsOpen(false)} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
              <Text style={styles.doneText}>완료</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minWidth: 56,
    height: 48,
    paddingHorizontal: 10,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  caption: { fontSize: 10, fontWeight: '700', color: colors.muted },
  triggerValue: { fontSize: 14, fontWeight: '700', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: {
    width: '100%',
    maxWidth: 460,
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    padding: 16,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  help: { fontSize: 13, color: colors.muted },
  warning: { fontSize: 13, color: colors.offline },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flex: 1, fontSize: 15, color: colors.text },
  value: { width: 44, textAlign: 'center', fontSize: 20, fontWeight: '700', color: colors.selected, fontVariant: ['tabular-nums'] },
  step: { minWidth: 44, height: 44, borderRadius: 10, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 15, fontWeight: '700', color: colors.text },
  done: { height: 48, borderRadius: 12, backgroundColor: colors.selected, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 16, fontWeight: '700', color: colors.onSelected },
});
