import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeviceProfile } from '../devices/types.ts';
import { useStoredState } from '../settings/useStoredState';
import {
  EMPTY_SHOW,
  addSong,
  moveSong,
  removeSong,
  replaceSong,
  sanitizeShow,
  songBatches,
  stepSong,
  type CueProblem,
  type DeviceMessages,
  type Show,
  type Song,
} from './show.ts';

const isIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
// 저장된 값은 그대로 받아 sanitizeShow 로 고친다. 형식 검사에서 떨어뜨리면 공연 전체가 빈 값으로 덮인다
const isAnything = (v: unknown): v is unknown => true;

/** 마지막으로 곡을 불렀을 때의 결과. 무대에서 바로 보이게 한다 */
export type SendReport = {
  readonly songId: string;
  /**
   * sent: 모두 보냄 / partial: 일부 큐를 못 보냄 / failed: 전송 실패 / empty: 보낼 큐 없음
   * stale: 현재 곡을 지워서 장비는 아직 지운 곡 상태
   */
  readonly status: 'sent' | 'partial' | 'failed' | 'empty' | 'stale';
  readonly problems: readonly CueProblem[];
  /** 전송에 실패한 장비의 짧은 이름 (QC, FM9 …) */
  readonly failedDevices: readonly string[];
};

type Options = {
  profiles: readonly DeviceProfile[];
  /**
   * 장비별 묶음을 알맞은 출력 장치로 보낸다. 모두 보냈을 때만 true.
   * 어느 장비가 실패했는지 알 수 있도록 묶음 하나씩 따로 부른다
   */
  sendBatch: (batches: readonly DeviceMessages[]) => boolean;
};

const report = (songId: string, status: SendReport['status'], problems: readonly CueProblem[] = [], failedDevices: readonly string[] = []): SendReport => ({
  songId,
  status,
  problems,
  failedDevices,
});

const sendOne = (sendBatch: Options['sendBatch'], batch: DeviceMessages) => {
  try {
    return sendBatch([batch]);
  } catch (error) {
    console.warn(`${batch.deviceId} 로 보내지 못했습니다`, error);
    return false;
  }
};

const sendSong = (profiles: readonly DeviceProfile[], song: Song, sendBatch: Options['sendBatch']): SendReport => {
  try {
    const { batches, problems } = songBatches(profiles, song);
    if (batches.length === 0) return report(song.id, problems.length === 0 ? 'empty' : 'failed', problems);
    // 한 장비가 실패해도 나머지 장비는 보낸다
    const failed = batches.filter((b) => !sendOne(sendBatch, b));
    const failedDevices = failed.map((b) => profiles.find((p) => p.id === b.deviceId)?.short ?? b.deviceId);
    if (failed.length === batches.length) return report(song.id, 'failed', problems, failedDevices);
    return report(song.id, failed.length > 0 || problems.length > 0 ? 'partial' : 'sent', problems, failedDevices);
  } catch (error) {
    // 무대에서 버튼 하나가 앱을 멈추게 두지 않는다. 화면에 실패로 보이게만 한다
    console.warn(`"${song.title}" 을 보내지 못했습니다`, error);
    return report(song.id, 'failed');
  }
};

/** 공연 세트리스트 상태: 곡 목록, 현재 곡, 곡 전환 시 전송 */
export function useShow({ profiles, sendBatch }: Options) {
  const [stored, setShow] = useStoredState<unknown>('setlist.show', EMPTY_SHOW, isAnything);
  const show: Show = useMemo(() => sanitizeShow(stored), [stored]);
  const [storedIndex, setStoredIndex] = useStoredState<number>('setlist.current', 0, isIndex);
  const [lastReport, setReport] = useState<SendReport | null>(null);

  // 곡을 지워 목록이 짧아져도 범위 안을 가리키게 한다
  const current = stepSong(show, storedIndex, 0);
  // 연달아 누르면 다시 그리기 전에 두 번째 누름이 올 수 있어, 마지막으로 간 곡을 따로 기억한다
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  // 저장된 번호가 곡 수를 넘으면 잘린 값으로 다시 저장한다. 나중에 곡을 늘렸을 때 보내지 않은 곡으로 튀지 않게
  useEffect(() => {
    if (storedIndex !== current) setStoredIndex(current);
  }, [storedIndex, current, setStoredIndex]);

  const song: Song | null = show.songs[current] ?? null;
  const nextSong: Song | null = show.songs[current + 1] ?? null;

  const moveTo = useCallback(
    (index: number) => {
      currentRef.current = index;
      setStoredIndex(index);
    },
    [setStoredIndex],
  );

  const go = useCallback(
    (index: number) => {
      const target = show.songs[index];
      if (target == null) return;
      moveTo(index);
      setReport(sendSong(profiles, target, sendBatch));
    },
    [show, profiles, sendBatch, moveTo],
  );

  const step = useCallback((delta: number) => go(stepSong(show, currentRef.current, delta)), [go, show]);

  const saveSong = useCallback(
    (next: Song) => {
      setShow(show.songs.some((s) => s.id === next.id) ? replaceSong(show, next) : addSong(show, next));
      // 고친 곡은 아직 보내지 않은 상태다
      setReport((prev) => (prev?.songId === next.id ? null : prev));
    },
    [show, setShow],
  );

  const deleteSong = useCallback(
    (id: string) => {
      const removedIndex = show.songs.findIndex((s) => s.id === id);
      if (removedIndex < 0) return;
      const next = removeSong(show, id);
      setShow(next);
      // 앞의 곡이나 현재 곡을 지우면 한 칸 당긴다.
      // 현재 곡을 지웠을 때 다음 곡을 현재로 두면, "다음" 을 누를 때 그 곡을 건너뛰게 된다
      const nextIndex = removedIndex <= current && current > 0 ? current - 1 : current;
      if (nextIndex !== current) moveTo(nextIndex);
      // 장비는 지운 곡 상태로 남아 있으니 화면에 알린다
      const shown = next.songs[stepSong(next, nextIndex, 0)];
      if (removedIndex === current && shown != null) setReport(report(shown.id, 'stale'));
    },
    [show, setShow, current, moveTo],
  );

  const reorder = useCallback(
    (from: number, to: number) => {
      const next = moveSong(show, from, to);
      if (next === show) return;
      setShow(next);
      // 현재 곡이 움직였거나 사이에 끼었으면 같은 곡을 계속 가리키게 한다
      const currentId = show.songs[current]?.id;
      const followed = next.songs.findIndex((s) => s.id === currentId);
      if (followed >= 0) moveTo(followed);
    },
    [show, setShow, current, moveTo],
  );

  const rename = useCallback((name: string) => setShow({ ...show, name }), [show, setShow]);

  // 다른 곡의 결과는 보이지 않게 한다
  const currentReport = lastReport != null && lastReport.songId === song?.id ? lastReport : null;

  return { show, current, song, nextSong, report: currentReport, go, step, saveSong, deleteSong, reorder, rename };
}

/** 겹치지 않는 곡 id. 기기 안에서만 쓰므로 시간 + 난수면 충분하다 */
export const newSongId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
