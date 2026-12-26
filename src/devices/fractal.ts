// Fractal Audio FM3 / FM9 / Axe-Fx III / AM4 (각 Owner's Manual 기준).
// 프리셋: CC#0(128개 묶음) + PC, 번호는 0부터. CC#32 는 쓰지 않는다.
// 씬·튜너·탭 템포의 CC 번호는 공장 기본값이 없고 본체 SETUP > MIDI/Remote 에서 사용자가 정한다.
import { assertRange, cc, programChange, readChannelMessage } from '../midi/messages.ts';
import { INITIAL_INCOMING, type DeviceProfile, type IncomingState, type ParseResult } from './types.ts';

/** 사용자가 본체에 지정한 CC 번호. 기본값은 흔히 쓰는 예시일 뿐이다 */
export type FractalCcMap = { scene: number; tuner: number; tap: number };
export const DEFAULT_FRACTAL_CC: FractalCcMap = { scene: 34, tuner: 15, tap: 14 };

type Model = {
  id: string;
  name: string;
  short: string;
  /** USB/블루투스 장치 이름 자동 선택 */
  pattern: RegExp;
  presetCount: number;
  sceneCount: number;
  hasBankSelect: boolean;
  label: (index: number) => string;
  note: string;
};

const numberLabel = (index: number) => String(index).padStart(3, '0');

// AM4: PC 0 = A1, 1 = A2 ... 103 = Z4
const am4Label = (index: number) => `${String.fromCharCode(65 + Math.floor(index / 4))}${(index % 4) + 1}`;

const MODELS: Model[] = [
  {
    id: 'fractal-fm9',
    name: 'Fractal FM9',
    short: 'FM9',
    pattern: /fm9/i,
    presetCount: 512,
    sceneCount: 8,
    hasBankSelect: true,
    label: numberLabel,
    note: 'USB MIDI 지원. 본체에서 PC Mapping 을 끄고, 씬·튜너·탭 CC 번호를 앱과 같게 지정하세요.',
  },
  {
    id: 'fractal-fm3',
    name: 'Fractal FM3',
    short: 'FM3',
    pattern: /fm3/i,
    presetCount: 512,
    sceneCount: 8,
    hasBankSelect: true,
    label: numberLabel,
    note: 'FM3 의 USB 는 MIDI 장치가 아닙니다. 5핀 MIDI IN 에 블루투스 MIDI 어댑터나 USB-MIDI 인터페이스가 필요합니다.',
  },
  {
    id: 'fractal-axe3',
    name: 'Fractal Axe-Fx III',
    short: 'AXE3',
    pattern: /axe-?fx/i,
    presetCount: 1024, // Mark II 기준. 초기형은 512
    sceneCount: 8,
    hasBankSelect: true,
    label: numberLabel,
    note: '초기형은 프리셋 512개(Mark II 는 1024개). 본체에서 PC Mapping 을 끄세요.',
  },
  {
    id: 'fractal-am4',
    name: 'Fractal AM4',
    short: 'AM4',
    pattern: /am4/i,
    presetCount: 104,
    sceneCount: 4,
    hasBankSelect: false,
    label: am4Label,
    note: 'MIDI 단자는 3.5mm TRS Type-A 입니다. 뱅크 선택은 지원하지 않습니다.',
  },
];

/** 받은 PC 와 씬 CC 를 해석한다. 본체 "Send MIDI PC" 는 뱅크 없이 PC 만 보낸다 */
export function parseFractal(
  model: Pick<Model, 'presetCount' | 'sceneCount'>,
  ccMap: FractalCcMap,
  state: IncomingState,
  bytes: readonly number[],
  context: { channel: number; setlist: number; index: number },
): ParseResult {
  const message = readChannelMessage(bytes, context.channel);
  if (message == null) return { state, event: null };
  if (message.type === 'pc') {
    // 뱅크를 받은 적이 없으면 지금 보고 있는 128개 묶음으로 가정한다
    const bank = state.bank ?? Math.floor(context.index / 128);
    const index = bank * 128 + message.program;
    const event = index < model.presetCount ? ({ kind: 'preset', setlist: 0, index } as const) : null;
    return { state: INITIAL_INCOMING, event };
  }
  if (message.num === 0) return { state: { ...state, bank: message.value }, event: null };
  if (message.num === ccMap.scene) {
    return { state, event: message.value < model.sceneCount ? { kind: 'scene', index: message.value } : null };
  }
  return { state, event: null };
}

const createProfile = (model: Model, ccMap: FractalCcMap): DeviceProfile => ({
  id: model.id,
  name: model.name,
  short: model.short,
  note: model.note,
  matches: (name) => model.pattern.test(name),
  tabs: ['Preset', 'Scene'],
  hasCustomCc: true,
  presets: {
    count: model.presetCount,
    perBank: 4,
    label: model.label,
    messages: (ch, index) => {
      assertRange('preset', index, 0, model.presetCount - 1);
      const pc = programChange(ch, index % 128);
      return model.hasBankSelect ? [cc(ch, 0, Math.floor(index / 128)), pc] : [pc];
    },
  },
  scenes: {
    count: model.sceneCount,
    letter: (index) => String(index + 1),
    message: (ch, index) => {
      assertRange('scene', index, 0, model.sceneCount - 1);
      return cc(ch, ccMap.scene, index); // 값 0 = 씬 1
    },
  },
  // 값의 의미는 매뉴얼에 없다. 켜기 127 / 끄기 0 으로 보낸다 (실기기 확인 필요)
  tuner: (ch, open) => cc(ch, ccMap.tuner, open ? 127 : 0),
  tap: (ch) => cc(ch, ccMap.tap, 127),
  parse: (state, bytes, context) => parseFractal(model, ccMap, state, bytes, context),
});

export const fractalProfiles = (ccMap: FractalCcMap = DEFAULT_FRACTAL_CC): DeviceProfile[] =>
  MODELS.map((model) => createProfile(model, ccMap));
