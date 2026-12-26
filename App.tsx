import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DEFAULT_FRACTAL_CC, DEFAULT_PROFILE_ID, deviceProfiles, findProfile, type DeviceProfile, type FractalCcMap, type Tab as TabName } from './src/devices';
import { INITIAL_INCOMING, type IncomingEvent } from './src/devices/types';
import { useMidi } from './src/midi/useMidi';
import { useStoredState } from './src/settings/useStoredState';
import { CcSettings } from './src/ui/CcSettings';
import type { DeviceMessages } from './src/setlist/show';
import { OptionSelect } from './src/ui/OptionSelect';
import { ShowMode } from './src/ui/ShowMode';
import { ArrowButton, BarButton, DeviceButton, Label, PAD_COLORS, Pad, RoundButton, Tab, colors, usePhone } from './src/ui/controls';

const LETTERS = ['A', 'B', 'C', 'D'];
// QC mini 는 A~D 가 두 번(I, II) 나오므로 4개 단위로 묶음 표시를 붙인다
const GROUP_SIZE = 4;
const GROUPS = ['I', 'II'];

/** 패드 수에 맞는 열 수. 세로는 2열, 가로는 4개 이하면 한 줄, 그보다 많으면 두 줄 */
const columnsFor = (count: number, portrait: boolean) => (portrait ? Math.min(2, count) : count <= 4 ? count : Math.ceil(count / 2));

const isString = (v: unknown): v is string => typeof v === 'string';
const isChannel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 16;
const isCcNumber = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 127;
const isFractalCc = (v: unknown): v is FractalCcMap =>
  typeof v === 'object' && v != null && ['scene', 'tuner', 'tap'].every((k) => isCcNumber((v as Record<string, unknown>)[k]));

type DeckProps = {
  profile: DeviceProfile;
  profiles: readonly DeviceProfile[];
  onProfileChange: (id: string) => void;
  channel: number;
  onChannelChange: (channel: number) => void;
  fractalCc: FractalCcMap;
  onFractalCcChange: (next: FractalCcMap) => void;
};

/** 탭마다 패드가 몇 개인지 */
const itemCount = (profile: DeviceProfile, tab: TabName) =>
  tab === 'Scene' ? (profile.scenes?.count ?? 0) : tab === 'Stomp' ? (profile.stomps?.short.length ?? 0) : profile.presets.perBank;

function Deck({ profile, profiles, onProfileChange, channel, onChannelChange, fractalCc, onFractalCcChange }: DeckProps) {
  const incoming = useRef(INITIAL_INCOMING);
  const [mode, setMode] = useState<TabName>(profile.tabs.includes('Scene') ? 'Scene' : profile.tabs[0]);
  const [setlist, setSetlist] = useState(profile.setlists?.initial ?? 0);
  const [index, setIndex] = useState(0);
  const [scene, setScene] = useState<number | null>(null);
  // ToneX 블록 켜짐/꺼짐. 본체가 알려 주지 않으면 앱이 마지막으로 보낸 값이고, 프리셋을 바꾸면 모른다(null)
  const allUnknown = () => (profile.stomps?.short ?? []).map((): boolean | null => null);
  const [stompOn, setStompOn] = useState<readonly (boolean | null)[]>(allUnknown);
  const [tunerOn, setTunerOn] = useState(false);
  const [isShowMode, setIsShowMode] = useState(false);
  const { device, send, selectNext, lastSend, lastReceived, raw, deviceCount, available } = useMidi(profile.matches, (bytes) => {
    if (profile.parse == null) return;
    const { state, event } = profile.parse(incoming.current, bytes, { channel, setlist, index });
    incoming.current = state;
    applyIncoming(event);
  });
  const phone = usePhone();
  const { width, height } = useWindowDimensions();
  const portrait = height > width;
  const gap = { gap: phone ? 8 : 12 };
  const stackedHeader = width < 600; // 좁으면 모드 탭을 둘째 줄로

  const count = itemCount(profile, mode);
  const perBank = profile.presets.perBank;
  const bankStart = Math.floor(index / perBank) * perBank;
  // Preset 탭은 뱅크 하나(고정 슬롯 4칸), 씬·스톰프는 전부 한 화면에
  const slotCount = mode === 'Preset' ? LETTERS.length : count;
  const columns = mode === 'Preset' ? (portrait ? 2 : 4) : columnsFor(count, portrait);

  // 본체에서 바꾼 상태를 화면에 반영한다
  const applyIncoming = (event: IncomingEvent | null) => {
    if (event == null) return;
    if (event.kind === 'scene') {
      // 씬 메시지는 본체가 Scene 모드라는 뜻이므로 탭도 맞춘다
      setMode('Scene');
      setScene(event.index);
    } else if (event.kind === 'mode') {
      if (profile.tabs.includes(event.mode)) {
        setMode(event.mode);
      }
    } else if (event.kind === 'stomp') {
      setStompOn((prev) => prev.map((on, i) => (i === event.index ? event.on : on)));
    } else if (event.kind === 'tuner') {
      setTunerOn(event.open);
    } else {
      setSetlist(event.setlist);
      setIndex(event.index);
      setScene(null);
      setStompOn(allUnknown());
    }
  };

  // 전송에 성공했을 때만 화면 상태를 바꾼다
  const loadPreset = (nextIndex: number) => {
    if (!send(...profile.presets.messages(channel, nextIndex, setlist))) return;
    setIndex(nextIndex);
    setScene(null);
    setStompOn(allUnknown());
  };
  const step = (delta: number) => loadPreset((index + delta + profile.presets.count) % profile.presets.count);

  const pressItem = (value: number) => {
    if (mode === 'Scene' && profile.scenes) {
      if (send(profile.scenes.message(channel, value))) setScene(value);
    } else if (mode === 'Stomp' && profile.stomps) {
      const next = stompOn[value] !== true;
      if (send(profile.stomps.message(channel, value, next)) && profile.stomps.latching) {
        setStompOn(stompOn.map((on, i) => (i === value ? next : on)));
      }
    } else if (bankStart + value < profile.presets.count) {
      loadPreset(bankStart + value);
    }
  };

  const changeTab = (tab: TabName) => {
    if (profile.tabMessage && !send(profile.tabMessage(channel, tab))) return;
    setMode(tab);
  };

  const letters =
    mode === 'Scene' ? Array.from({ length: count }, (_, i) => profile.scenes?.letter(i) ?? '') : mode === 'Stomp' ? (profile.stomps?.short ?? []) : [];
  const repeats = new Set(letters).size < letters.length;
  const groupName = (value: number) => (repeats ? ` ${GROUPS[Math.floor(value / GROUP_SIZE)]}` : '');
  const valueOf = (slot: number) => (mode === 'Preset' ? bankStart + slot : slot);
  const exists = (slot: number) => (mode === 'Preset' ? slot < perBank && bankStart + slot < profile.presets.count : valueOf(slot) < count);
  const isActive = (slot: number) => {
    const value = valueOf(slot);
    if (mode === 'Scene') return scene === value;
    if (mode === 'Stomp') return profile.stomps?.latching === true && stompOn[value] === true;
    return index === value;
  };
  const padLetter = (slot: number) => {
    const value = valueOf(slot);
    if (mode === 'Scene') return profile.scenes?.letter(value) ?? '';
    if (mode === 'Stomp') return profile.stomps?.short[value] ?? '';
    return LETTERS[slot];
  };
  const padCaption = (slot: number) => {
    const value = valueOf(slot);
    if (mode === 'Preset') return profile.presets.label(value);
    if (mode === 'Stomp' && profile.stomps?.latching) return stompText(value);
    return `${mode.toUpperCase()}${groupName(value)}`;
  };
  const padLabel = (slot: number) => {
    const value = valueOf(slot);
    if (mode === 'Preset') return `Preset ${profile.presets.label(value)}`;
    if (mode === 'Stomp') return stompLabel(value);
    return `Scene ${padLetter(slot)}${groupName(value)}`;
  };
  const stompText = (value: number) => (stompOn[value] == null ? '—' : stompOn[value] ? 'ON' : 'OFF');
  const stompLabel = (value: number) => {
    const name = profile.stomps?.names[value] ?? '';
    if (!profile.stomps?.latching) return name;
    return `${name} ${stompOn[value] == null ? '상태 모름' : stompOn[value] ? '켜짐' : '꺼짐'}`;
  };
  // 장비별 출력(rig) 설정이 생기기 전까지는 지금 고른 장비의 곡 큐만 지금 출력으로 보낸다.
  // 다른 장비 큐가 섞여 있으면 보내지 않은 것이 있으므로 false 를 돌려준다
  const sendBatch = (batches: readonly DeviceMessages[]) => {
    const mine = batches.filter((b) => b.deviceId === profile.id);
    // 하나가 실패해도 나머지 채널은 보낸다
    const results = mine.map((b) => send(...b.messages));
    return results.every(Boolean) && mine.length === batches.length;
  };
  const status = device?.name ?? (available ? '연결 안 됨' : Platform.OS === 'ios' ? '네이티브 빌드 필요' : 'iOS 전용');
  const setlists = profile.setlists;

  const tabs = profile.tabs.length > 1 && (
    <View style={[styles.row, styles.tabs, !stackedHeader && !phone && styles.tabsTablet]}>
      {profile.tabs.map((m) => (
        <Tab key={m} label={`${m} 모드`} text={m} active={m === mode} style={styles.fill} onPress={() => changeTab(m)} />
      ))}
    </View>
  );

  if (isShowMode) {
    return (
      <SafeAreaView style={[styles.screen, phone && styles.screenPhone]}>
        <ShowMode
          profiles={profiles}
          sendBatch={sendBatch}
          defaultCue={{ deviceId: profile.id, channel, preset: 0 }}
          onClose={() => setIsShowMode(false)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, gap, phone && styles.screenPhone]}>
      <View style={[styles.row, gap]}>
        <DeviceButton label={`MIDI 장치: ${status}`} name={status} connected={device != null} onPress={selectNext} style={styles.fill} />
        {!stackedHeader && tabs}
        <View style={[styles.row, styles.utilities, !stackedHeader && styles.fill]}>
          <OptionSelect
            caption="DEV"
            title="장비 템플릿"
            value={profile.id}
            short={profile.short}
            options={profiles.map((p) => ({ value: p.id, name: p.name, note: p.note }))}
            onChange={onProfileChange}
          />
          {profile.hasCustomCc && <CcSettings value={fractalCc} note={profile.note} onChange={onFractalCcChange} />}
          {/* 보낼 setlist 만 고른다. 실제 전송은 프리셋을 고를 때 */}
          {setlists && (
            <OptionSelect
              caption="SET"
              title="Setlist"
              value={setlist}
              short={setlists.short(setlist)}
              options={Array.from({ length: setlists.count }, (_, n) => ({ value: n, name: setlists.name(n), note: `CC32 ${n}` }))}
              onChange={setSetlist}
            />
          )}
          <RoundButton label="공연 모드 열기" caption="SHOW" value="▶" onPress={() => setIsShowMode(true)} />
          <RoundButton label={`MIDI 채널 ${channel}`} caption="CH" value={channel} onPress={() => onChannelChange((channel % 16) + 1)} />
        </View>
      </View>
      {stackedHeader && tabs}

      <View style={[styles.row, gap]}>
        <View style={[styles.row, styles.fill, styles.field]}>
          <ArrowButton label="이전 프리셋" direction="left" onPress={() => step(-1)} />
          <ArrowButton label="다음 프리셋" direction="right" onPress={() => step(1)} />
          <View style={[styles.row, styles.fill, styles.preset]}>
            <Label size={24} bold>{profile.presets.label(index)}</Label>
            <Label color={colors.text}>{setlists ? setlists.name(setlist) : profile.name}</Label>
          </View>
        </View>
      </View>

      <View style={[styles.fill, gap]}>
        {Array.from({ length: Math.ceil(slotCount / columns) }, (_, row) => row * columns).map((start) => (
          <View key={start} style={[styles.padRow, gap, styles.fill]}>
            {Array.from({ length: columns }, (_, offset) => {
              const slot = start + offset;
              if (slot >= slotCount || !exists(slot)) return <View key={slot} style={styles.fill} />;
              return (
                <Pad
                  key={slot}
                  label={padLabel(slot)}
                  letter={padLetter(slot)}
                  caption={padCaption(slot)}
                  color={PAD_COLORS[valueOf(slot) % PAD_COLORS.length]}
                  active={isActive(slot)}
                  style={styles.fill}
                  onPress={() => pressItem(valueOf(slot))}
                />
              );
            })}
          </View>
        ))}
      </View>

      <View style={[styles.row, styles.bottomBar]}>
        {profile.tuner && (
          <BarButton
            label="Tuner"
            text="Tuner"
            active={tunerOn}
            style={styles.fill}
            onPress={() => profile.tuner && send(profile.tuner(channel, !tunerOn)) && setTunerOn(!tunerOn)}
          />
        )}
        {profile.tuner && profile.tap && <View style={styles.divider} />}
        {profile.tap && <BarButton label="Tap Tempo" text="Tap Tempo" style={styles.fill} onPress={() => profile.tap && send(profile.tap(channel))} />}
      </View>
      {/* 진단 줄: 실기기 확인이 끝나면 지운다 */}
      <Label size={11} color={colors.text}>{`MIDI 장치 ${deviceCount}개 · ${device?.name ?? '선택 없음'} · 보냄 ${lastSend ?? '-'} · 받음 ${lastReceived ?? '-'}`}</Label>
      <Label size={11} color={colors.muted}>{`원본 수신 ${raw.count}회 · ${raw.last ?? '-'}`}</Label>
    </SafeAreaView>
  );
}

function Root() {
  const [profileId, setProfileId] = useStoredState('device.profile', DEFAULT_PROFILE_ID, isString);
  const [channel, setChannel] = useStoredState('midi.channel', 1, isChannel);
  const [fractalCc, setFractalCc] = useStoredState('fractal.cc', DEFAULT_FRACTAL_CC, isFractalCc);
  const profiles = useMemo(() => deviceProfiles(fractalCc), [fractalCc]);
  const profile = findProfile(profiles, profileId);

  // 장비를 바꾸면 key 가 바뀌어 화면 상태(프리셋·씬 등)를 새로 시작한다
  return (
    <Deck
      key={profile.id}
      profile={profile}
      profiles={profiles}
      onProfileChange={setProfileId}
      channel={channel}
      onChannelChange={setChannel}
      fractalCc={fractalCc}
      onFractalCcChange={setFractalCc}
    />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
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
  bottomBar: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 4 },
  divider: { width: 1, height: 20, marginHorizontal: 4, backgroundColor: colors.line },
});
