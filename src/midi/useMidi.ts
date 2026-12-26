import { useCallback, useEffect, useRef, useState } from 'react';
import QcMidi, { type Destination } from '../../modules/qc-midi';
import { useStoredState } from '../settings/useStoredState';
import { toHex, type MidiMessage } from './messages.ts';

const isNameOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

const readDestinations = (): Destination[] => QcMidi?.getDestinations() ?? [];

const sameList = (a: Destination[], b: Destination[]) =>
  a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

/**
 * matches: 직접 고른 장치가 없을 때 자동으로 고를 장치 이름 조건
 * onReceive: 장비가 보낸 채널 메시지 하나마다 불린다
 */
export function useMidi(matches: (name: string) => boolean, onReceive?: (bytes: number[]) => void) {
  const [destinations, setDestinations] = useState<Destination[]>(readDestinations);
  // 직접 고른 장치는 이름으로 저장한다. 다시 꽂으면 id 가 바뀔 수 있기 때문 (예: WIDI 같은 무선 어댑터)
  const [selectedName, setSelectedName] = useStoredState('midi.output', null, isNameOrNull);
  const [lastSend, setLastSend] = useState<string | null>(null); // 진단용: 마지막 전송 결과
  const [lastReceived, setLastReceived] = useState<string | null>(null); // 진단용: 마지막 수신
  const [raw, setRaw] = useState<{ count: number; last: string | null }>({ count: 0, last: null }); // 진단용: 형식 무관 수신
  const onReceiveRef = useRef(onReceive);

  useEffect(() => {
    onReceiveRef.current = onReceive;
  });

  useEffect(() => {
    const sub = QcMidi?.addListener('onMidiMessage', ({ bytes }) => {
      setLastReceived(toHex(bytes));
      onReceiveRef.current?.(bytes);
    });
    const rawSub = QcMidi?.addListener('onMidiRaw', ({ hex }) => setRaw((prev) => ({ count: prev.count + 1, last: hex })));
    return () => {
      sub?.remove();
      rawSub?.remove();
    };
  }, []);

  const refresh = useCallback(() => {
    const next = readDestinations();
    setDestinations((prev) => (sameList(prev, next) ? prev : next));
    return next;
  }, []);

  // 장치 목록 변경(핫플러그) 구독. 초기 목록은 useState 초기값으로 읽는다.
  useEffect(() => {
    const sub = QcMidi?.addListener('onDevicesChanged', refresh);
    return () => sub?.remove();
  }, [refresh]);

  // 직접 고른 장치가 있으면 그것, 없으면 고른 장비 템플릿과 이름이 맞는 장치
  const device = destinations.find((d) => d.name === selectedName) ?? destinations.find((d) => matches(d.name)) ?? null;
  const deviceId = device?.id ?? null;

  // 모든 메시지를 보냈을 때만 true. 범위 밖 값은 messages.ts 에서 이미 막는다.
  const send = useCallback(
    (...messages: MidiMessage[]) => {
      const hex = messages.map(toHex).join(' | ');
      if (deviceId == null || QcMidi == null) {
        setLastSend(`${hex}  ✗ 장치 없음 (목록 ${destinations.length}개)`);
        return false;
      }
      const ok = messages.every((m) => QcMidi?.send(deviceId, m) === true);
      setLastSend(`${hex}  ${ok ? '✓' : '✗ 전송 실패'}`);
      return ok;
    },
    [deviceId, destinations.length],
  );

  const selectNext = useCallback(() => {
    const list = refresh();
    if (list.length === 0) return;
    const i = list.findIndex((d) => d.id === deviceId);
    setSelectedName(list[(i + 1) % list.length].name);
  }, [refresh, deviceId, setSelectedName]);

  return { device, send, selectNext, lastSend, lastReceived, raw, deviceCount: destinations.length, available: QcMidi != null };
}
