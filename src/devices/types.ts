import type { MidiMessage } from '../midi/messages.ts';

/** 화면 탭. 장비마다 쓰는 탭만 고른다 */
export type Tab = 'Preset' | 'Scene' | 'Stomp';

/** 본체가 보낸 메시지를 해석한 결과 */
export type IncomingEvent =
  | { kind: 'scene'; index: number }
  | { kind: 'mode'; mode: Tab }
  | { kind: 'tuner'; open: boolean }
  | { kind: 'stomp'; index: number; on: boolean }
  | { kind: 'preset'; setlist: number; index: number };

/** PC 앞에 오는 뱅크 선택 메시지를 기억해 둔다 */
export type IncomingState = { readonly bank: number | null; readonly setlist: number | null };
export const INITIAL_INCOMING: IncomingState = { bank: null, setlist: null };

/** 해석할 때 필요한 앱의 현재 상태 */
export type IncomingContext = { channel: number; setlist: number; index: number };

export type ParseResult = { state: IncomingState; event: IncomingEvent | null };

export type StompSpec = {
  /** 패드에 크게 보이는 짧은 이름 */
  readonly short: readonly string[];
  /** 스크린 리더용 이름 */
  readonly names: readonly string[];
  /**
   * true: 앱이 켜짐/꺼짐을 기억하고 값으로 보낸다 (ToneX).
   * false: 누를 때마다 본체가 알아서 토글한다 (QC 풋스위치).
   */
  readonly latching: boolean;
  message(channel: number, index: number, on: boolean): MidiMessage;
};

export interface DeviceProfile {
  readonly id: string;
  /** 고르는 목록에 보이는 이름 */
  readonly name: string;
  /** SET 버튼처럼 좁은 자리에 보이는 이름 */
  readonly short: string;
  /** 연결 방법 등 사용자 안내 */
  readonly note?: string;
  /** USB/블루투스 MIDI 장치 이름으로 자동 선택할지 */
  matches(deviceName: string): boolean;
  readonly tabs: readonly Tab[];
  readonly presets: {
    readonly count: number;
    /** Preset 탭에서 한 화면에 보이는 수 (1~4) */
    readonly perBank: number;
    label(index: number): string;
    messages(channel: number, index: number, setlist: number): MidiMessage[];
  };
  readonly setlists?: {
    readonly count: number;
    readonly initial: number;
    name(setlist: number): string;
    short(setlist: number): string;
  };
  readonly scenes?: {
    readonly count: number;
    /** 패드에 크게 보이는 이름 (QC: A~D, Fractal: 1~8) */
    letter(index: number): string;
    message(channel: number, index: number): MidiMessage;
  };
  readonly stomps?: StompSpec;
  /** 씬·튜너·탭 CC 번호를 사용자가 정하는 장비 (Fractal) */
  readonly hasCustomCc?: boolean;
  /** 탭을 바꿀 때 본체 모드도 바꾸는 장비만 (QC) */
  tabMessage?(channel: number, tab: Tab): MidiMessage;
  tuner?(channel: number, open: boolean): MidiMessage;
  tap?(channel: number): MidiMessage;
  parse?(state: IncomingState, bytes: readonly number[], context: IncomingContext): ParseResult;
}

export const SCENE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
