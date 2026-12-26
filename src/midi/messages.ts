// 장비와 무관한 MIDI 채널 메시지 도구. channel 은 1~16.
export type MidiMessage = number[];

export const assertRange = (name: string, value: number, min: number, max: number) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer in ${min}..${max}, got ${value}`);
  }
};

const status = (base: number, channel: number) => {
  assertRange('channel', channel, 1, 16);
  return base | (channel - 1);
};

export const cc = (channel: number, num: number, value: number): MidiMessage => {
  assertRange('cc number', num, 0, 127);
  assertRange('cc value', value, 0, 127);
  return [status(0xb0, channel), num, value];
};

export const programChange = (channel: number, program: number): MidiMessage => {
  assertRange('program', program, 0, 127);
  return [status(0xc0, channel), program];
};

/** 받은 메시지가 이 채널의 CC / PC 인지 꺼낸다 */
export const readChannelMessage = (bytes: readonly number[], channel: number) => {
  const [statusByte, data1, data2] = bytes;
  if (statusByte == null || data1 == null || (statusByte & 0x0f) !== channel - 1) return null;
  const type = statusByte & 0xf0;
  if (type === 0xc0) return { type: 'pc', program: data1 } as const;
  if (type === 0xb0 && data2 != null) return { type: 'cc', num: data1, value: data2 } as const;
  return null;
};

export const toHex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
