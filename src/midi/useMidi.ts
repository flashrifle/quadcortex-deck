import { useCallback, useEffect, useRef, useState } from 'react';
import QcMidi, { type Destination } from '../../modules/qc-midi';
import { toHex, type MidiMessage } from './messages';

const isQuadCortex = (d: Destination) => /quad\s*cortex/i.test(d.name);

const readDestinations = (): Destination[] => QcMidi?.getDestinations() ?? [];

const sameList = (a: Destination[], b: Destination[]) =>
  a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

/** onReceive: QC 가 보낸 채널 메시지 하나마다 불린다 */
export function useMidi(onReceive?: (bytes: number[]) => void) {
  const [destinations, setDestinations] = useState<Destination[]>(readDestinations);
  const [selectedId, setSelectedId] = useState<number | null>(null);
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

  // 직접 고른 장치가 있으면 그것, 없으면 Quad Cortex 자동 선택
  const device = destinations.find((d) => d.id === selectedId) ?? destinations.find(isQuadCortex) ?? null;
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
    setSelectedId(list[(i + 1) % list.length].id);
  }, [refresh, deviceId]);

  return { device, send, selectNext, lastSend, lastReceived, raw, deviceCount: destinations.length, available: QcMidi != null };
}
