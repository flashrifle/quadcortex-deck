// IK Multimedia ToneX Pedal / ToneX ONE+ (Pedal 매뉴얼 v1.6.22, ONE+ 매뉴얼 기준).
// CC 번호는 본체에 고정되어 있다. 씬 개념은 없고, 블록(게이트·컴프·모듈·딜레이·리버브)을 켜고 끈다.
// 원본 ToneX ONE 과 Plug 는 매뉴얼에 MIDI 가 없어 지원하지 않는다.
import { assertRange, cc, programChange, readChannelMessage } from '../midi/messages.ts';
import { INITIAL_INCOMING, type DeviceProfile, type ParseResult, type StompSpec } from './types.ts';

// 블록 Power CC (값 0 = 끄기, 127 = 켜기)
const BLOCKS = [
  { short: 'GATE', name: '노이즈 게이트', cc: 14 },
  { short: 'COMP', name: '컴프레서', cc: 18 },
  { short: 'MOD', name: '모듈레이션', cc: 32 },
  { short: 'DLY', name: '딜레이', cc: 2 },
  { short: 'REV', name: '리버브', cc: 75 },
] as const;

const stomps: StompSpec = {
  short: BLOCKS.map((b) => b.short),
  names: BLOCKS.map((b) => b.name),
  latching: true,
  message: (ch, index, on) => {
    assertRange('block', index, 0, BLOCKS.length - 1);
    return cc(ch, BLOCKS[index].cc, on ? 127 : 0);
  },
};

// 튜너 CC9, 탭 CC10 은 매뉴얼에 "Toggle" 로만 적혀 있다. 누를 때마다 127 을 보낸다 (실기기 확인 필요)
const tuner = (ch: number) => cc(ch, 9, 127);
const tap = (ch: number) => cc(ch, 10, 127);

/** Pedal: 50뱅크 × A/B/C = 150개. 0 = 00A, 1 = 00B, 2 = 00C, 3 = 01A */
export const PEDAL_PRESET_COUNT = 150;
export const pedalLabel = (index: number) => `${String(Math.floor(index / 3)).padStart(2, '0')}${'ABC'[index % 3]}`;

/** Pedal: PC 0~127 은 MIDI Patch Bank 0, 128번째부터는 CC#0 = 1 을 먼저 보낸다 */
export const pedalPreset = (ch: number, index: number) => {
  assertRange('preset', index, 0, PEDAL_PRESET_COUNT - 1);
  return [cc(ch, 0, index >> 7), programChange(ch, index & 0x7f)];
};

export const ONE_PLUS_PRESET_COUNT = 20;
export const onePlusPreset = (ch: number, index: number) => {
  assertRange('preset', index, 0, ONE_PLUS_PRESET_COUNT - 1);
  return [programChange(ch, index)];
};

const ONE_PLUS_NAME = /tonex\s*one/i;

const parsePc =
  (count: number) =>
  (state: typeof INITIAL_INCOMING, bytes: readonly number[], context: { channel: number; index: number }): ParseResult => {
    const message = readChannelMessage(bytes, context.channel);
    if (message == null) return { state, event: null };
    if (message.type === 'cc') {
      if (message.num === 0) return { state: { ...state, bank: message.value }, event: null };
      // 본체가 블록 Power CC 를 보내 주면 화면의 켜짐/꺼짐을 맞춘다
      const block = BLOCKS.findIndex((b) => b.cc === message.num);
      return { state, event: block < 0 ? null : { kind: 'stomp', index: block, on: message.value >= 64 } };
    }
    const index = (state.bank ?? Math.floor(context.index / 128)) * 128 + message.program;
    return { state: INITIAL_INCOMING, event: index < count ? { kind: 'preset', setlist: 0, index } : null };
  };

export const tonexPedal: DeviceProfile = {
  id: 'tonex-pedal',
  name: 'ToneX Pedal',
  short: 'TX',
  note: '본체 MIDI 채널을 앱의 CH 와 같게 맞추세요.',
  // "TONEX" 안에 "one" 이 들어 있으므로 "tonex 다음의 one" 만 ONE+ 로 본다
  matches: (name) => /tonex/i.test(name) && !ONE_PLUS_NAME.test(name),
  tabs: ['Preset', 'Stomp'],
  presets: { count: PEDAL_PRESET_COUNT, perBank: 3, label: pedalLabel, messages: (ch, index) => pedalPreset(ch, index) },
  stomps,
  tuner,
  tap,
  parse: parsePc(PEDAL_PRESET_COUNT),
};

export const tonexOnePlus: DeviceProfile = {
  id: 'tonex-one-plus',
  name: 'ToneX ONE+',
  short: 'TX1+',
  note: 'MIDI 단자는 3.5mm TRS Type-A 입니다. 본체 블루투스는 MIDI 용이 아닙니다.',
  matches: (name) => ONE_PLUS_NAME.test(name),
  tabs: ['Preset', 'Stomp'],
  presets: {
    count: ONE_PLUS_PRESET_COUNT,
    perBank: 4,
    label: (index) => String(index + 1),
    messages: (ch, index) => onePlusPreset(ch, index),
  },
  stomps,
  tuner,
  tap,
  parse: parsePc(ONE_PLUS_PRESET_COUNT),
};
