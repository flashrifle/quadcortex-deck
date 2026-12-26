import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

export const colors = {
  background: '#0f1013',
  panel: '#1c1e22',
  field: '#3a3d43',
  line: '#4a4e56',
  text: '#f2f3f5',
  muted: '#a9adb6',
  selected: '#ffd84a',
  onSelected: '#17181b',
  accent: '#5fe08a',
  offline: '#ff6b61',
};

// 노란색은 "선택됨" 전용이라 패드 테두리에는 쓰지 않는다
export const PAD_COLORS = ['#5fe08a', '#ff6b61', '#e9ebef', '#8280ff', '#ff9d52', '#45dcc4', '#58b7ff', '#ff83c0'];

// 고정 크기 버튼 안에서 글자가 넘치지 않도록 시스템 글자 확대를 제한한다
const MAX_FONT_SCALE = 1.2;

// 짧은 변이 600pt 미만이면 아이폰 크기
export function usePhone() {
  const { width, height } = useWindowDimensions();
  return Math.min(width, height) < 600;
}

type ButtonProps = {
  label: string; // 스크린 리더용
  onPress: () => void;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
};

function Touch({ label, onPress, active, style, children }: ButtonProps & { children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPressIn={onPress}
      // VoiceOver 활성화는 onPressIn 을 거치지 않는다
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onPress}
      style={({ pressed }) => [styles.touch, style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

export function Label({ children, size = 14, color = colors.text, bold }: { children: ReactNode; size?: number; color?: string; bold?: boolean }) {
  return (
    <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { fontSize: size, color }, bold && styles.bold]}>
      {children}
    </Text>
  );
}

/** 상단 왼쪽: 연결 상태. 누르면 다음 장치 */
export function DeviceButton({ name, connected, ...rest }: ButtonProps & { name: string; connected: boolean }) {
  return (
    <Touch {...rest} style={[styles.device, rest.style]}>
      <View style={[styles.dot, connected ? styles.dotOn : styles.dotOff]} />
      <Label size={15} bold>{name}</Label>
    </Touch>
  );
}

/** 선택된 항목 위에 선이 표시되는 탭 */
export function Tab({ text, ...rest }: ButtonProps & { text: string }) {
  return (
    <Touch {...rest} style={[styles.tab, rest.active && styles.tabActive, rest.style]}>
      <Label color={rest.active ? colors.text : colors.muted} bold>{text.toUpperCase()}</Label>
    </Touch>
  );
}

/** 작은 제목 + 값이 들어가는 원형 버튼 */
export function RoundButton({ caption, value, ...rest }: ButtonProps & { caption: string; value: number | string }) {
  return (
    <Touch {...rest} style={[styles.round, rest.style]}>
      <Label size={10} color={colors.muted} bold>{caption}</Label>
      <Label size={16} bold>{value}</Label>
    </Touch>
  );
}

export function ArrowButton({ direction, ...rest }: ButtonProps & { direction: 'left' | 'right' }) {
  return (
    <Touch {...rest} style={[styles.arrow, rest.style]}>
      <View style={[styles.chevron, direction === 'left' ? styles.chevronLeft : styles.chevronRight]} />
    </Touch>
  );
}

export function Chip({ text, ...rest }: ButtonProps & { text: string }) {
  return (
    <Touch {...rest} style={[styles.chip, rest.active && styles.selected, rest.style]}>
      <Label size={16} color={rest.active ? colors.onSelected : colors.text} bold>{text}</Label>
    </Touch>
  );
}

export function Pad({ letter, caption, color, ...rest }: ButtonProps & { letter: string; caption: string; color: string }) {
  const phone = usePhone();
  return (
    <Touch {...rest} style={[styles.pad, { borderColor: color }, !phone && styles.padTablet, rest.active && styles.selected, rest.style]}>
      <Label size={phone ? 30 : 48} color={rest.active ? colors.onSelected : colors.text} bold>{letter}</Label>
      <Label size={phone ? 12 : 15} color={rest.active ? colors.onSelected : colors.muted} bold>{caption}</Label>
    </Touch>
  );
}

export function BarButton({ text, ...rest }: ButtonProps & { text: string }) {
  return (
    <Touch {...rest} style={[styles.bar, rest.active && styles.selected, rest.style]}>
      <Label color={rest.active ? colors.onSelected : colors.text} bold>{text.toUpperCase()}</Label>
    </Touch>
  );
}

const styles = StyleSheet.create({
  touch: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  pressed: { opacity: 0.55 },
  label: { fontWeight: '500', flexShrink: 1 },
  bold: { fontWeight: '700' },
  selected: { backgroundColor: colors.selected, borderColor: colors.selected },
  device: { flexDirection: 'row', justifyContent: 'flex-start', gap: 8, paddingHorizontal: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  dotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dotOff: { borderColor: colors.offline },
  tab: { borderTopWidth: 3, borderTopColor: 'transparent', paddingHorizontal: 4, paddingBottom: 3 },
  tabActive: { borderTopColor: colors.accent },
  round: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.panel },
  arrow: { width: 48, height: 48 },
  chevron: { width: 12, height: 12, borderColor: colors.text, borderTopWidth: 3, borderRightWidth: 3 },
  chevronLeft: { transform: [{ rotate: '-135deg' }], marginLeft: 5 },
  chevronRight: { transform: [{ rotate: '45deg' }], marginRight: 5 },
  chip: { width: 46, height: 48, borderRadius: 8, backgroundColor: colors.panel },
  pad: { borderRadius: 16, borderWidth: 3, backgroundColor: colors.panel, paddingHorizontal: 4 },
  padTablet: { borderRadius: 24, borderWidth: 4, gap: 4 },
  bar: { paddingHorizontal: 8, borderRadius: 8 },
});
