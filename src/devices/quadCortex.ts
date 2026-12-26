// Neural DSP Quad Cortex mini. 수신 CC 번호는 본체에 고정되어 있다 (QC mini 매뉴얼).
import { assertRange, cc, programChange, readChannelMessage, type MidiMessage } from '../midi/messages.ts';
import { INITIAL_INCOMING, type DeviceProfile, type IncomingEvent, type IncomingState, type Tab } from './types.ts';

export { INITIAL_INCOMING };

export const MODES = ['Preset', 'Scene', 'Stomp'] as const satisfies readonly Tab[];
export type Mode = (typeof MODES)[number];

// CC#47 값. 본체에서 세 모드를 모두 켠 기본 설정 기준.
// 본체 설정에서 모드를 일부 끄면 번호가 당겨진다는 보고가 있다(예: Scene/Stomp만 쓰면 0=Scene).
const MODE_VALUES: Record<Mode, number> = { Preset: 0, Scene: 1, Stomp: 2 };
const MODE_BY_VALUE = new Map<number, Mode>(MODES.map((m) => [MODE_VALUES[m], m]));

export const SCENE_COUNT = 8;
export const PRESET_COUNT = 256;
/** CC#32 값 0~12 (Neural DSP 지원 문서) */
export const SETLIST_COUNT = 13;
/** QC mini 표기: 뱅크당 4개 (0=1A, 3=1D, 4=2A ... 255=64D) */
export const PRESETS_PER_BANK = 4;

export const scene = (ch: number, index: number) => {
  assertRange('scene', index, 0, SCENE_COUNT - 1);
  return cc(ch, 43, index); // 0=A ... 7=H
};
export const footswitch = (ch: number, index: number) => {
  assertRange('footswitch', index, 0, 7);
  return cc(ch, 35 + index, 127); // 누를 때마다 토글
};
export const mode = (ch: number, m: Mode) => cc(ch, 47, MODE_VALUES[m]);
export const tapTempo = (ch: number) => cc(ch, 44, 127);
export const tuner = (ch: number, open: boolean) => cc(ch, 45, open ? 127 : 0);

/** setlist: 0~12 / preset: 0~255. CC#0(128개 묶음) → CC#32(setlist) → PC 순서로 보낸다. */
export const preset = (ch: number, setlist: number, index: number): MidiMessage[] => {
  assertRange('setlist', setlist, 0, SETLIST_COUNT - 1);
  assertRange('preset', index, 0, PRESET_COUNT - 1);
  return [cc(ch, 0, index >> 7), cc(ch, 32, setlist), programChange(ch, index & 0x7f)];
};

/** CC#32 값 → 이름. 실기기 확인: 0 = Factory, 1 = My Presets, 2 이상은 사용자 setlist 순서. */
export const setlistName = (setlist: number) =>
  setlist === 0 ? 'Factory' : setlist === 1 ? 'My Presets' : `Setlist ${setlist - 1}`;
export const setlistShort = (setlist: number) => (setlist === 0 ? 'FAC' : setlist === 1 ? 'MY' : `S${setlist - 1}`);

export const presetLabel = (index: number) =>
  `${Math.floor(index / PRESETS_PER_BANK) + 1}${'ABCD'[index % PRESETS_PER_BANK]}`;

/**
 * 본체가 보낸 바이트 하나를 해석한다. 본체는 기본 상태에서 아무것도 보내지 않고,
 * 발판·On Preset Load 에 사용자가 넣은 메시지만 온다.
 * currentSetlist: PC 앞에 CC#32 가 없었을 때 쓸 setlist
 */
export function parseIncoming(
  state: IncomingState,
  bytes: readonly number[],
  channel: number,
  currentSetlist: number,
): { state: IncomingState; event: IncomingEvent | null } {
  const message = readChannelMessage(bytes, channel);
  if (message == null) return { state, event: null };

  if (message.type === 'pc') {
    const setlist = state.setlist ?? currentSetlist;
    const index = (state.bank ?? 0) * 128 + message.program;
    const event = index < PRESET_COUNT && setlist < SETLIST_COUNT ? ({ kind: 'preset', setlist, index } as const) : null;
    return { state: INITIAL_INCOMING, event };
  }

  const { num, value } = message;
  switch (num) {
    case 0:
      return { state: { ...state, bank: value }, event: null };
    case 32:
      return { state: { ...state, setlist: value }, event: null };
    case 43:
      return { state, event: value < SCENE_COUNT ? { kind: 'scene', index: value } : null };
    case 45:
      return { state, event: { kind: 'tuner', open: value >= 64 } };
    case 47: {
      const m = MODE_BY_VALUE.get(value);
      return { state, event: m ? { kind: 'mode', mode: m } : null };
    }
    default:
      return { state, event: null };
  }
}

const FOOTSWITCHES = ['A', 'B', 'C', 'D', 'A', 'B', 'C', 'D'];

export const quadCortexMini: DeviceProfile = {
  id: 'qc-mini',
  name: 'Quad Cortex mini',
  short: 'QC',
  note: '본체 Settings → Device → MIDI → MIDI Over USB 를 켜세요.',
  matches: (name) => /quad\s*cortex/i.test(name),
  tabs: MODES,
  presets: {
    count: PRESET_COUNT,
    perBank: PRESETS_PER_BANK,
    label: presetLabel,
    messages: (ch, index, setlist) => preset(ch, setlist, index),
  },
  setlists: { count: SETLIST_COUNT, initial: 1, name: setlistName, short: setlistShort },
  scenes: { count: SCENE_COUNT, letter: (i) => 'ABCD'[i % 4], message: scene },
  stomps: {
    short: FOOTSWITCHES,
    names: FOOTSWITCHES.map((letter, i) => `풋스위치 ${letter} ${i < 4 ? 'I' : 'II'}`),
    latching: false,
    message: (ch, index) => footswitch(ch, index),
  },
  tabMessage: (ch, tab) => mode(ch, tab),
  tuner,
  tap: tapTempo,
  parse: (state, bytes, { channel, setlist }) => parseIncoming(state, bytes, channel, setlist),
};
