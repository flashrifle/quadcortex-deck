// Quad Cortex 수신 MIDI 메시지. channel 은 1~16.
export type MidiMessage = number[];

const assertRange = (name: string, value: number, min: number, max: number) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer in ${min}..${max}, got ${value}`);
  }
};

const status = (base: number, channel: number) => {
  assertRange('channel', channel, 1, 16);
  return base | (channel - 1);
};

const cc = (channel: number, num: number, value: number): MidiMessage => {
  assertRange('cc number', num, 0, 127);
  assertRange('cc value', value, 0, 127);
  return [status(0xb0, channel), num, value];
};

export const MODES = ['Preset', 'Scene', 'Stomp'] as const;
export type Mode = (typeof MODES)[number];

// CC#47 값. 본체에서 세 모드를 모두 켠 기본 설정 기준.
// 본체 설정에서 모드를 일부 끄면 번호가 당겨진다는 보고가 있다(예: Scene/Stomp만 쓰면 0=Scene).
const MODE_VALUES: Record<Mode, number> = { Preset: 0, Scene: 1, Stomp: 2 };

export const SCENE_COUNT = 8;
export const PRESET_COUNT = 256;
/** CC#32 값 0~12 (Neural DSP 지원 문서) */
export const SETLIST_COUNT = 13;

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
  return [cc(ch, 0, index >> 7), cc(ch, 32, setlist), [status(0xc0, ch), index & 0x7f]];
};

/** CC#32 값 → 이름. 실기기 확인: 1 = My Presets. 0 = Factory 로 추정, 2 이상은 사용자 setlist 순서. */
export const setlistName = (setlist: number) =>
  setlist === 0 ? 'Factory' : setlist === 1 ? 'My Presets' : `Setlist ${setlist - 1}`;
export const setlistShort = (setlist: number) => (setlist === 0 ? 'FAC' : setlist === 1 ? 'MY' : `S${setlist - 1}`);

/** QC mini 표기: 뱅크당 4개 (0=1A, 3=1D, 4=2A ... 255=64D) */
export const PRESETS_PER_BANK = 4;
export const presetLabel = (index: number) =>
  `${Math.floor(index / PRESETS_PER_BANK) + 1}${'ABCD'[index % PRESETS_PER_BANK]}`;

// ---- QC 가 보내는 메시지 해석 (본체에서 바꾼 상태를 앱에 반영) ----

export type IncomingEvent =
  | { kind: 'scene'; index: number }
  | { kind: 'mode'; mode: Mode }
  | { kind: 'tuner'; open: boolean }
  | { kind: 'preset'; setlist: number; index: number };

/** PC 앞에 오는 CC#0(128개 묶음)과 CC#32(setlist)를 기억해 둔다 */
export type IncomingState = { readonly bank: number; readonly setlist: number | null };
export const INITIAL_INCOMING: IncomingState = { bank: 0, setlist: null };

const MODE_BY_VALUE = new Map<number, Mode>(MODES.map((m) => [MODE_VALUES[m], m]));

/**
 * 받은 바이트 하나를 해석한다. 앱 채널이 아닌 메시지와 모르는 메시지는 event 없이 state 만 돌려준다.
 * currentSetlist: PC 앞에 CC#32 가 없었을 때 쓸 setlist
 */
export function parseIncoming(
  state: IncomingState,
  bytes: readonly number[],
  channel: number,
  currentSetlist: number,
): { state: IncomingState; event: IncomingEvent | null } {
  const [statusByte, data1, data2] = bytes;
  if (statusByte == null || data1 == null || (statusByte & 0x0f) !== channel - 1) return { state, event: null };
  const type = statusByte & 0xf0;

  if (type === 0xc0) {
    const setlist = state.setlist ?? currentSetlist;
    const index = state.bank * 128 + data1;
    const event = index < PRESET_COUNT && setlist < SETLIST_COUNT ? ({ kind: 'preset', setlist, index } as const) : null;
    return { state: INITIAL_INCOMING, event };
  }
  if (type !== 0xb0 || data2 == null) return { state, event: null };

  switch (data1) {
    case 0:
      return { state: { ...state, bank: data2 }, event: null };
    case 32:
      return { state: { ...state, setlist: data2 }, event: null };
    case 43:
      return { state, event: data2 < SCENE_COUNT ? { kind: 'scene', index: data2 } : null };
    case 45:
      return { state, event: { kind: 'tuner', open: data2 >= 64 } };
    case 47: {
      const mode = MODE_BY_VALUE.get(data2);
      return { state, event: mode ? { kind: 'mode', mode } : null };
    }
    default:
      return { state, event: null };
  }
}

export const toHex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
