import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';

const read = <T,>(key: string, fallback: T, isValid: (value: unknown) => value is T): T => {
  try {
    const raw = Storage.getItemSync(key);
    if (raw == null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : fallback;
  } catch (error) {
    console.warn(`설정 "${key}" 을 읽지 못해 기본값을 씁니다`, error);
    return fallback;
  }
};

/** 기기에 저장되는 상태. 저장된 값이 형식에 맞지 않으면 기본값을 쓴다 */
export function useStoredState<T>(key: string, fallback: T, isValid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => read(key, fallback, isValid));
  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        Storage.setItemSync(key, JSON.stringify(next));
      } catch (error) {
        console.warn(`설정 "${key}" 을 저장하지 못했습니다`, error);
      }
    },
    [key],
  );
  return [value, update] as const;
}
