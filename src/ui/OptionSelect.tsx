import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from './controls';

export type Option<T> = { value: T; name: string; note?: string };

type Props<T> = {
  /** 버튼 위 작은 글씨 (예: SET, DEV) */
  caption: string;
  /** 목록 위 제목 */
  title: string;
  value: T;
  /** 버튼에 보이는 짧은 값 */
  short: string;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
};

/** 누르면 목록이 뜨는 선택 상자. 고르기만 하고 MIDI 는 보내지 않는다. */
export function OptionSelect<T extends string | number>({ caption, title, value, short, options, onChange }: Props<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const choose = (next: T) => {
    onChange(next);
    setIsOpen(false);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${current?.name ?? short}, 눌러서 바꾸기`}
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={styles.caption}>{caption}</Text>
        <View style={styles.valueRow}>
          <Text style={styles.value} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {short}
          </Text>
          <View style={styles.caret} />
        </View>
      </Pressable>

      <Modal visible={isOpen} transparent animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setIsOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setIsOpen(false)} accessibilityRole="button" accessibilityLabel="닫기">
          {/* 시트 안쪽을 눌러도 닫히지 않게 이벤트를 여기서 멈춘다 */}
          <Pressable style={styles.sheet} onPress={() => {}} accessible={false}>
            <Text style={styles.title}>{title}</Text>
            <ScrollView bounces={false}>
              {options.map((option) => {
                const isSelected = option.value === value;
                return (
                  <Pressable
                    key={String(option.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => choose(option.value)}
                    style={({ pressed }) => [styles.option, isSelected && styles.optionSelected, pressed && styles.pressed]}
                  >
                    <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{option.name}</Text>
                    {option.note != null && (
                      <Text style={[styles.optionNote, isSelected && styles.optionTextSelected]}>{option.note}</Text>
                    )}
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
    maxWidth: 420,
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
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  optionSelected: { backgroundColor: colors.selected },
  optionText: { fontSize: 17, fontWeight: '600', color: colors.text },
  optionNote: { fontSize: 12, color: colors.muted },
  optionTextSelected: { color: colors.onSelected },
});
