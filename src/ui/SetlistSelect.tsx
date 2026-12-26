import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from './controls';

type Props = {
  value: number;
  count: number;
  nameOf: (setlist: number) => string;
  shortOf: (setlist: number) => string;
  onChange: (setlist: number) => void;
};

/** SET 버튼을 누르면 setlist 목록이 뜨는 선택 상자. 고르기만 하고 MIDI 는 보내지 않는다. */
export function SetlistSelect({ value, count, nameOf, shortOf, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const choose = (setlist: number) => {
    onChange(setlist);
    setIsOpen(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Setlist ${nameOf(value)}, 눌러서 바꾸기`}
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.caption}>SET</Text>
        <View style={styles.valueRow}>
          <Text style={styles.value} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {shortOf(value)}
          </Text>
          <View style={styles.caret} />
        </View>
      </Pressable>

      <Modal visible={isOpen} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setIsOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setIsOpen(false)} accessibilityLabel="닫기">
          {/* 시트 안쪽을 눌러도 닫히지 않게 이벤트를 여기서 멈춘다 */}
          <Pressable style={styles.sheet} onPress={() => {}} accessible={false}>
            <Text style={styles.title}>Setlist</Text>
            <ScrollView bounces={false}>
              {Array.from({ length: count }, (_, setlist) => {
                const isSelected = setlist === value;
                return (
                  <Pressable
                    key={setlist}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => choose(setlist)}
                    style={({ pressed }) => [styles.option, isSelected && styles.optionSelected, pressed && styles.pressed]}
                  >
                    <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{nameOf(setlist)}</Text>
                    <Text style={[styles.optionNote, isSelected && styles.optionTextSelected]}>CC32 {setlist}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minWidth: 64,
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
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  value: { fontSize: 15, fontWeight: '700', color: colors.text },
  // 아래 방향 삼각형: 목록이 열린다는 표시
  caret: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.muted,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  title: { fontSize: 13, fontWeight: '700', color: colors.muted, paddingHorizontal: 12, paddingBottom: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  optionSelected: { backgroundColor: colors.selected },
  optionText: { fontSize: 17, fontWeight: '600', color: colors.text },
  optionNote: { fontSize: 12, color: colors.muted },
  optionTextSelected: { color: colors.onSelected },
});
