// 공연 세트리스트: 곡 하나를 고르면 여러 장비의 프리셋·씬을 한꺼번에 바꾼다.
// 장비별 MIDI 값 계산은 devices/ 의 템플릿에 맡기고, 여기서는 조합·검증·순서만 다룬다.
import type { DeviceProfile } from '../devices/types.ts';
import type { MidiMessage } from '../midi/messages.ts';

/** 곡 하나에서 장비 하나가 할 일 */
export type Cue = {
  readonly deviceId: string;
  /** 1~16. 장비마다 채널이 다를 수 있어 큐에 둔다 */
  readonly channel: number;
  /** 0부터. 표시는 장비 템플릿의 presets.label 로 */
  readonly preset: number;
  /** QC처럼 세트리스트가 있는 장비만. 없으면 템플릿의 initial */
  readonly setlist?: number;
  /** 프리셋을 불러온 뒤 고를 씬. 없으면 프리셋 기본 씬 그대로 */
  readonly scene?: number;
};

export type Song = {
  readonly id: string;
  readonly title: string;
  /** 무대에서 볼 짧은 메모 (키, BPM 등) */
  readonly note?: string;
  readonly cues: readonly Cue[];
};

export type Show = {
  readonly name: string;
  readonly songs: readonly Song[];
};

/** 같은 장비·채널로 보낼 메시지 묶음. 실제 전송 장치를 고르는 일은 호출하는 쪽이 한다 */
export type DeviceMessages = {
  readonly deviceId: string;
  readonly channel: number;
  readonly messages: MidiMessage[];
};

const findDevice = (profiles: readonly DeviceProfile[], id: string) => {
  const profile = profiles.find((p) => p.id === id);
  // 다른 장비로 대신 보내면 엉뚱한 프리셋이 불리므로 기본값으로 넘어가지 않는다
  if (profile == null) throw new Error(`unknown device "${id}"`);
  return profile;
};

/** 큐 하나 → 보낼 메시지. 범위 밖 값은 장비 템플릿이 RangeError 로 막는다 */
export function cueMessages(profiles: readonly DeviceProfile[], cue: Cue): MidiMessage[] {
  const profile = findDevice(profiles, cue.deviceId);
  const setlist = cue.setlist ?? profile.setlists?.initial ?? 0;
  const messages = profile.presets.messages(cue.channel, cue.preset, setlist);
  if (cue.scene == null) return messages;
  if (profile.scenes == null) throw new Error(`device "${profile.id}" has no scenes`);
  return [...messages, profile.scenes.message(cue.channel, cue.scene)];
}

const inRange = (v: number, count: number) => Number.isInteger(v) && v >= 0 && v < count;

/**
 * 저장된 큐가 지금 장비 템플릿으로 보낼 수 있는지. 문제가 없으면 null.
 * 장비를 지우거나 기종을 바꾸면 범위가 달라지므로 보내기 전에 매번 본다.
 */
export function cueProblem(profiles: readonly DeviceProfile[], cue: Cue): string | null {
  const profile = profiles.find((p) => p.id === cue.deviceId);
  if (profile == null) return `장비 "${cue.deviceId}" 가 목록에 없습니다`;
  if (!inRange(cue.channel - 1, 16)) return `채널 ${cue.channel} 은 1~16 이 아닙니다`;
  if (!inRange(cue.preset, profile.presets.count)) return `${profile.short} 프리셋 번호가 범위를 벗어났습니다`;
  if (cue.setlist != null && !inRange(cue.setlist, profile.setlists?.count ?? 1)) {
    return `${profile.short} 세트리스트 번호가 범위를 벗어났습니다`;
  }
  if (cue.scene != null && !inRange(cue.scene, profile.scenes?.count ?? 0)) return `${profile.short} 씬 번호가 범위를 벗어났습니다`;
  return null;
}

const PAGES = ['I', 'II', 'III', 'IV'];
const PADS_PER_PAGE = 4;

/** 씬 패드 이름. QC처럼 A~D 를 페이지마다 다시 쓰는 장비는 "A II" 처럼 페이지를 붙인다 */
export const sceneLabel = (profile: DeviceProfile, index: number): string => {
  const scenes = profile.scenes;
  if (scenes == null) return String(index + 1);
  const letters = Array.from({ length: scenes.count }, (_, i) => scenes.letter(i));
  const repeats = new Set(letters).size < letters.length;
  return repeats ? `${scenes.letter(index)} ${PAGES[Math.floor(index / PADS_PER_PAGE)] ?? ''}`.trim() : scenes.letter(index);
};

/** 무대에서 읽을 한 줄 요약: "QC · S1 · 2B · 씬 C" */
export function describeCue(profiles: readonly DeviceProfile[], cue: Cue): string {
  const profile = profiles.find((p) => p.id === cue.deviceId);
  if (profile == null) return `${cue.deviceId} · 장비 없음`;
  const parts = [profile.short];
  if (profile.setlists != null) parts.push(profile.setlists.short(cue.setlist ?? profile.setlists.initial));
  parts.push(profile.presets.label(cue.preset));
  if (cue.scene != null) parts.push(`씬 ${sceneLabel(profile, cue.scene)}`);
  return parts.join(' · ');
}

export type CueProblem ={ readonly cue: Cue; readonly message: string };

/**
 * 곡 하나 → 장비·채널별 메시지 묶음 (큐 순서 유지).
 * 보낼 수 없는 큐는 건너뛰고 problems 로 알린다. 공연 중에 한 장비 때문에 나머지가 멈추면 안 된다.
 */
export function songBatches(
  profiles: readonly DeviceProfile[],
  song: Song,
): { batches: DeviceMessages[]; problems: CueProblem[] } {
  return song.cues.reduce<{ batches: DeviceMessages[]; problems: CueProblem[] }>(
    ({ batches, problems }, cue) => {
      const problem = cueProblem(profiles, cue);
      if (problem != null) return { batches, problems: [...problems, { cue, message: problem }] };
      let messages: MidiMessage[];
      try {
        messages = cueMessages(profiles, cue);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { batches, problems: [...problems, { cue, message: `${cue.deviceId}: ${message}` }] };
      }
      const i = batches.findIndex((g) => g.deviceId === cue.deviceId && g.channel === cue.channel);
      const next =
        i < 0
          ? [...batches, { deviceId: cue.deviceId, channel: cue.channel, messages }]
          : batches.map((g, j) => (j === i ? { ...g, messages: [...g.messages, ...messages] } : g));
      return { batches: next, problems };
    },
    { batches: [], problems: [] },
  );
}

/** 다음/이전 곡 인덱스. 끝에서 멈춘다 (공연 중 첫 곡으로 돌아가면 위험하다) */
export const stepSong = (show: Show, index: number, delta: number) =>
  show.songs.length === 0 ? 0 : Math.min(Math.max(index + delta, 0), show.songs.length - 1);

export const addSong = (show: Show, song: Song): Show => ({ ...show, songs: [...show.songs, song] });

export const removeSong = (show: Show, id: string): Show => ({ ...show, songs: show.songs.filter((s) => s.id !== id) });

/** from 자리의 곡을 to 자리로. 범위 밖이면 그대로 */
export function moveSong(show: Show, from: number, to: number): Show {
  const n = show.songs.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return show;
  const rest = show.songs.filter((_, i) => i !== from);
  return { ...show, songs: [...rest.slice(0, to), show.songs[from], ...rest.slice(to)] };
}

export const replaceSong = (show: Show, song: Song): Show => ({
  ...show,
  songs: show.songs.map((s) => (s.id === song.id ? song : s)),
});

// --- 저장된 JSON 검증 ---

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isOptionalInt = (v: unknown, min: number, max: number) => v === undefined || isInt(v, min, max);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v != null && !Array.isArray(v);

// 장비별 최댓값은 보낼 때 템플릿이 다시 검사한다. 여기서는 MIDI 로 표현 가능한 범위만 본다
const MAX_PRESET = 16383; // CC0(0~127) × 128 + PC
/** 저장 값이 커져 앱이 느려지지 않도록 잡아 둔 한도. 공연 하나에 충분한 크기 */
export const MAX_SONGS = 500;
export const MAX_CUES = 16;
const MAX_TEXT = 200;

const isTitle = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_TEXT;

const isCue = (v: unknown): v is Cue =>
  isRecord(v) &&
  typeof v.deviceId === 'string' &&
  isInt(v.channel, 1, 16) &&
  isInt(v.preset, 0, MAX_PRESET) &&
  isOptionalInt(v.setlist, 0, 127) &&
  isOptionalInt(v.scene, 0, 127);

const isSong = (v: unknown): v is Song =>
  isRecord(v) &&
  typeof v.id === 'string' &&
  isTitle(v.title) &&
  (v.note === undefined || (typeof v.note === 'string' && v.note.length <= MAX_TEXT)) &&
  Array.isArray(v.cues) &&
  v.cues.length <= MAX_CUES &&
  v.cues.every(isCue);

export function isShow(v: unknown): v is Show {
  if (!isRecord(v) || typeof v.name !== 'string' || !Array.isArray(v.songs) || v.songs.length > MAX_SONGS || !v.songs.every(isSong)) return false;
  const ids = v.songs.map((s: Song) => s.id);
  return new Set(ids).size === ids.length;
}

export const EMPTY_SHOW: Show = { name: '공연', songs: [] };

/**
 * 저장된 값 → 쓸 수 있는 공연. 큐 하나가 망가졌다고 공연 전체를 버리지 않는다.
 * 형식이 틀린 큐·곡과 겹치는 id 만 빼고 나머지는 살린다.
 */
export function sanitizeShow(v: unknown): Show {
  if (!isRecord(v)) return EMPTY_SHOW;
  const rawSongs = Array.isArray(v.songs) ? v.songs : [];
  const songs = rawSongs.reduce<Song[]>((kept, s) => {
    if (kept.length >= MAX_SONGS) return kept;
    if (!isRecord(s) || typeof s.id !== 'string' || !isTitle(s.title)) return kept;
    if (kept.some((k) => k.id === s.id)) return kept;
    const cues = Array.isArray(s.cues) ? s.cues.filter(isCue).slice(0, MAX_CUES) : [];
    const note = typeof s.note === 'string' ? s.note.slice(0, MAX_TEXT) : undefined;
    return [...kept, { id: s.id, title: s.title, ...(note != null && { note }), cues }];
  }, []);
  return { name: typeof v.name === 'string' ? v.name : EMPTY_SHOW.name, songs };
}
