import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as midi from './src/midi/messages';
import { useMidi } from './src/midi/useMidi';
import { SetlistSelect } from './src/ui/SetlistSelect';
import { ArrowButton, BarButton, Chip, DeviceButton, Label, PAD_COLORS, Pad, RoundButton, Tab, colors, usePhone } from './src/ui/controls';

// mini 는 풋스위치 A~D × 2페이지 (값 0~3 = I, 4~7 = II)
const LETTERS = ['A', 'B', 'C', 'D'];
const PAGES = ['I', 'II'];

function Deck() {
  const incoming = useRef(midi.INITIAL_INCOMING);
  const { device, send, selectNext, lastSend, lastReceived, raw, deviceCount, available } = useMidi((bytes) => {
    const { state, event } = midi.parseIncoming(incoming.current, bytes, channel, setlist);
    incoming.current = state;
    applyIncoming(event);
  });
  const [channel, setChannel] = useState(1);
  const [mode, setMode] = useState<midi.Mode>('Scene');
  const [setlist, setSetlist] = useState(1);
  const [index, setIndex] = useState(0);
  const [scene, setScene] = useState<number | null>(null);
  const [tunerOn, setTunerOn] = useState(false);
  const [page, setPage] = useState(0);
  const phone = usePhone();
  const { width, height } = useWindowDimensions();
  const portrait = height > width;
  const columns = portrait ? 2 : 4;
  const gap = { gap: phone ? 8 : 12 };
  const stackedHeader = width < 600; // 좁으면 모드 탭을 둘째 줄로
  const showChips = !phone && width >= 740;

  // 본체에서 바꾼 상태를 화면에 반영한다
  const applyIncoming = (event: midi.IncomingEvent | null) => {
    if (event == null) return;
    if (event.kind === 'scene') {
      // 씬 메시지는 본체가 Scene 모드라는 뜻이므로 탭도 맞춘다
      setMode('Scene');
      setScene(event.index);
      setPage(Math.floor(event.index / 4));
    } else if (event.kind === 'mode') {
      setMode(event.mode);
    } else if (event.kind === 'tuner') {
      setTunerOn(event.open);
    } else {
      setSetlist(event.setlist);
      setIndex(event.index);
      setScene(null);
    }
  };

  // 전송에 성공했을 때만 화면 상태를 바꾼다
  const loadPreset = (nextSetlist: number, nextIndex: number) => {
    if (!send(...midi.preset(channel, nextSetlist, nextIndex))) return;
    setSetlist(nextSetlist);
    setIndex(nextIndex);
    setScene(null);
  };
  const step = (delta: number) => loadPreset(setlist, (index + delta + midi.PRESET_COUNT) % midi.PRESET_COUNT);

  const onPad = (i: number) => {
    if (mode === 'Scene') {
      if (send(midi.scene(channel, page * 4 + i))) setScene(page * 4 + i);
    } else if (mode === 'Stomp') {
      send(midi.footswitch(channel, page * 4 + i));
    } else {
      loadPreset(setlist, bankStart + i);
    }
  };

  const onThisPage = scene != null && Math.floor(scene / 4) === page;
  const selected = mode === 'Scene' ? (onThisPage ? scene % 4 : null) : mode === 'Preset' ? index % 4 : null;
  const status = device?.name ?? (available ? '연결 안 됨' : Platform.OS === 'ios' ? '네이티브 빌드 필요' : 'iOS 전용');

  const bankStart = Math.floor(index / midi.PRESETS_PER_BANK) * midi.PRESETS_PER_BANK;
  const padCaption = (i: number) => (mode === 'Preset' ? midi.presetLabel(bankStart + i) : `${mode.toUpperCase()} ${PAGES[page]}`);
  const padLabel = (i: number) => (mode === 'Preset' ? `Preset ${midi.presetLabel(bankStart + i)}` : `${mode} ${LETTERS[i]} ${PAGES[page]}`);

  const tabs = (
    <View style={[styles.row, styles.tabs, !stackedHeader && !phone && styles.tabsTablet]}>
      {midi.MODES.map((m) => (
        <Tab key={m} label={`${m} 모드`} text={m} active={m === mode} style={styles.fill} onPress={() => send(midi.mode(channel, m)) && setMode(m)} />
      ))}
    </View>
  );

  return (
    <SafeAreaView style={[styles.screen, gap, phone && styles.screenPhone]}>
      <View style={[styles.row, gap]}>
        <DeviceButton label={`MIDI 장치: ${status}`} name={status} connected={device != null} onPress={selectNext} style={styles.fill} />
        {!stackedHeader && tabs}
        <View style={[styles.row, styles.utilities, !stackedHeader && styles.fill]}>
          {/* 보낼 setlist 만 고른다. 실제 전송은 프리셋을 고를 때 */}
          <SetlistSelect value={setlist} count={midi.SETLIST_COUNT} nameOf={midi.setlistName} shortOf={midi.setlistShort} onChange={setSetlist} />
          {mode !== 'Preset' && <RoundButton label={`페이지 ${PAGES[page]}`} caption="PAGE" value={PAGES[page]} onPress={() => setPage(1 - page)} />}
          <RoundButton label={`MIDI 채널 ${channel}`} caption="CH" value={channel} onPress={() => setChannel((channel % 16) + 1)} />
        </View>
      </View>
      {stackedHeader && tabs}

      <View style={[styles.row, gap]}>
        <View style={[styles.row, styles.fill, styles.field]}>
          <ArrowButton label="이전 프리셋" direction="left" onPress={() => step(-1)} />
          <ArrowButton label="다음 프리셋" direction="right" onPress={() => step(1)} />
          <View style={[styles.row, styles.fill, styles.preset]}>
            <Label size={24} bold>{midi.presetLabel(index)}</Label>
            <Label color={colors.text}>{midi.setlistName(setlist)}</Label>
          </View>
        </View>
        {showChips && mode !== 'Preset' && (
          <View style={[styles.row, styles.chips]}>
            {PAGES.flatMap((pageName, p) =>
              LETTERS.map((letter, i) => (
                <Chip
                  key={letter + pageName}
                  label={`${mode} ${letter} ${pageName}`}
                  text={`${letter}${pageName}`}
                  active={mode === 'Scene' && scene === p * 4 + i}
                  style={p === 1 && i === 0 && styles.chipGroup}
                  onPress={() => {
                    const value = p * 4 + i;
                    setPage(p);
                    if (mode === 'Stomp') send(midi.footswitch(channel, value));
                    else if (send(midi.scene(channel, value))) setScene(value);
                  }}
                />
              )),
            )}
          </View>
        )}
      </View>

      <View style={[styles.fill, gap]}>
        {Array.from({ length: LETTERS.length / columns }, (_, row) => row * columns).map((start) => (
          <View key={start} style={[styles.padRow, gap, styles.fill]}>
            {LETTERS.slice(start, start + columns).map((letter, offset) => {
              const i = start + offset;
              return (
                <Pad key={letter} label={padLabel(i)} letter={letter} caption={padCaption(i)} color={PAD_COLORS[i]} active={selected === i} style={styles.fill} onPress={() => onPad(i)} />
              );
            })}
          </View>
        ))}
      </View>

      <View style={[styles.row, styles.bottomBar]}>
        <BarButton label="Tuner" text="Tuner" active={tunerOn} style={styles.fill} onPress={() => send(midi.tuner(channel, !tunerOn)) && setTunerOn(!tunerOn)} />
        <View style={styles.divider} />
        <BarButton label="Tap Tempo" text="Tap Tempo" style={styles.fill} onPress={() => send(midi.tapTempo(channel))} />
      </View>
      {/* 진단 줄: 실기기 확인이 끝나면 지운다 */}
      <Label size={11} color={colors.text}>{`MIDI 장치 ${deviceCount}개 · ${device?.name ?? '선택 없음'} · 보냄 ${lastSend ?? '-'} · 받음 ${lastReceived ?? '-'}`}</Label>
      <Label size={11} color={colors.muted}>{`원본 수신 ${raw.count}회 · ${raw.last ?? '-'}`}</Label>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Deck />
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: 12 },
  screenPhone: { padding: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  padRow: { flexDirection: 'row', alignItems: 'stretch' },
  fill: { flex: 1 },
  tabs: { minWidth: 240 },
  tabsTablet: { minWidth: 330 },
  utilities: { justifyContent: 'flex-end', gap: 8 },
  field: { backgroundColor: colors.field, borderRadius: 8 },
  preset: { gap: 12, paddingLeft: 8, paddingRight: 12 },
  chips: { gap: 4 },
  chipGroup: { marginLeft: 8 },
  bottomBar: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 4 },
  divider: { width: 1, height: 20, marginHorizontal: 4, backgroundColor: colors.line },
});
