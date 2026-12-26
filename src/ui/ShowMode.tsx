import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DeviceProfile } from '../devices/types.ts';
import { describeCue, type Cue, type DeviceMessages } from '../setlist/show.ts';
import { useShow, type SendReport } from '../setlist/useShow';
import { SongList } from './SongList';
import { BarButton, Label, colors, usePhone } from './controls';

type Props = {
  profiles: readonly DeviceProfile[];
  /** 장비별 묶음을 알맞은 출력 장치로 보낸다. 모두 보냈을 때만 true */
  sendBatch: (batches: readonly DeviceMessages[]) => boolean;
  /** 새 곡·새 장비 줄에 미리 넣을 값 (보통 지금 덱의 장비와 채널, 프리셋 0) */
  defaultCue: Cue;
  onClose?: () => void;
};

/**
 * 공연 화면. 곡 이름을 크게 보여 주고, 이전/다음 버튼으로 곡을 넘기면
 * 곡에 적어 둔 모든 장비의 프리셋·씬을 한 번에 보낸다.
 */
export function ShowMode({ profiles, sendBatch, defaultCue, onClose }: Props) {
  const { show, current, song, nextSong, report, go, step, saveSong, deleteSong, reorder, rename } = useShow({ profiles, sendBatch });
  const [isEditing, setIsEditing] = useState(show.songs.length === 0);
  const phone = usePhone();
  const total = show.songs.length;
  const isReported = report != null && song != null && report.songId === song.id;
  const status = song == null ? null : statusText(isReported ? report : null);
  // 버튼 안의 글씨는 VoiceOver 가 읽지 않으므로 메모·결과까지 이름에 넣는다
  const cardLabel =
    song == null ? '곡 없음' : [`${total}곡 중 ${current + 1}번째`, song.title, song.note, status?.text, '눌러서 다시 보내기'].filter(Boolean).join(', ');

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {onClose != null ? <BarButton text="덱" label="공연 화면 닫고 덱으로" onPress={onClose} /> : <View />}
        <Label size={15} color={colors.muted} bold>{show.name}</Label>
        <BarButton text="곡 목록" label="곡 목록 편집" onPress={() => setIsEditing(true)} />
      </View>

      <Pressable
        style={styles.current}
        accessibilityRole="button"
        accessibilityLabel={cardLabel}
        onPress={() => go(current)}
      >
        <Label size={phone ? 15 : 18} color={colors.muted} bold>{total === 0 ? '— / —' : `${current + 1} / ${total}`}</Label>
        <Text style={[styles.title, phone && styles.titlePhone]} numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
          {song?.title ?? '곡을 추가하세요'}
        </Text>
        {song?.note != null && <Label size={phone ? 18 : 24} color={colors.selected} bold>{song.note}</Label>}
        {song != null && (
          <View style={styles.cues}>
            {song.cues.map((c, i) => (
              <Label key={i} size={phone ? 14 : 17} color={colors.text}>{describeCue(profiles, c)}</Label>
            ))}
          </View>
        )}
        {status != null && (
          <Text style={[styles.status, { color: status.color }]} numberOfLines={2} maxFontSizeMultiplier={1.2} accessibilityLiveRegion="polite">
            {status.text}
          </Text>
        )}
      </Pressable>

      <View style={styles.next}>
        <Label size={13} color={colors.muted} bold>다음</Label>
        <Label size={phone ? 17 : 22} bold>{nextSong?.title ?? '마지막 곡'}</Label>
      </View>

      <View style={styles.nav}>
        <BigButton text="◀  이전" label="이전 곡" disabled={current === 0 || total === 0} onPress={() => step(-1)} />
        <BigButton text="다음  ▶" label="다음 곡" primary disabled={nextSong == null} onPress={() => step(1)} />
      </View>

      {isEditing && (
        <SongList
          show={show}
          current={current}
          profiles={profiles}
          defaultCue={defaultCue}
          onGo={(i) => {
            go(i);
            setIsEditing(false);
          }}
          onSave={saveSong}
          onDelete={deleteSong}
          onMove={reorder}
          onRename={rename}
          onClose={() => setIsEditing(false)}
        />
      )}
    </View>
  );
}

/** 무대에서 읽을 전송 결과. 화면 글씨와 스크린 리더가 같은 문장을 쓴다 */
const statusText = (report: SendReport | null) => {
  if (report == null) return { text: '아직 보내지 않음 · 누르면 보냅니다', color: colors.muted };
  const reasons = [
    ...report.failedDevices.map((d) => `${d} 보내지 못함 · 연결 확인`),
    ...report.problems.map((p) => p.message),
  ];
  const first = reasons[0];
  const more = reasons.length > 1 ? ` 외 ${reasons.length - 1}건` : '';
  switch (report.status) {
    case 'sent':
      return { text: '✓ 보냄', color: colors.accent };
    case 'stale':
      return { text: '⚠ 장비는 지운 곡 상태입니다 · 눌러서 이 곡 보내기', color: colors.selected };
    case 'empty':
      return { text: '보낼 장비가 없습니다 · 곡 목록에서 장비를 추가하세요', color: colors.selected };
    case 'partial':
      return { text: `△ 일부만 보냄 · ${first ?? ''}${more}`, color: colors.selected };
    case 'failed':
      return { text: `✗ ${first ?? '전송 실패 · 연결을 확인하세요'}${more}`, color: colors.offline };
  }
};

type BigProps = { text: string; label: string; onPress: () => void; disabled?: boolean; primary?: boolean };

/** 발로 밟듯 크게 누르는 버튼. 끝에서는 눌러도 아무 일도 없다 */
function BigButton({ text, label, onPress, disabled, primary }: BigProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={onPress}
      // VoiceOver 두 번 탭은 onPressIn 을 거치지 않는다
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => !disabled && onPress()}
      style={({ pressed }) => [styles.big, primary && styles.bigPrimary, disabled && styles.bigDisabled, pressed && styles.pressed]}
    >
      <Label size={24} color={primary && !disabled ? colors.onSelected : colors.text} bold>{text}</Label>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  current: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.panel, borderRadius: 20, padding: 20 },
  title: { color: colors.text, fontSize: 64, fontWeight: '800', textAlign: 'center' },
  titlePhone: { fontSize: 40 },
  cues: { alignItems: 'center', gap: 4 },
  status: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  next: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 10 },
  nav: { flexDirection: 'row', gap: 12, height: 96 },
  big: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 3, borderColor: colors.line, backgroundColor: colors.panel },
  bigPrimary: { flex: 2, backgroundColor: colors.selected, borderColor: colors.selected },
  bigDisabled: { opacity: 0.35 },
  pressed: { opacity: 0.55 },
});
