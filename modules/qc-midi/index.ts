import { NativeModule, requireOptionalNativeModule } from 'expo';

export type Destination = { id: number; name: string };

declare class QcMidiModule extends NativeModule<{ onDevicesChanged: () => void; onMidiMessage: (event: { bytes: number[] }) => void; onMidiRaw: (event: { hex: string }) => void }> {
  getDestinations(): Destination[];
  send(destinationId: number, bytes: number[]): boolean;
}

// Expo Go 처럼 네이티브 모듈이 없는 환경에서는 null
export default requireOptionalNativeModule<QcMidiModule>('QcMidi');
