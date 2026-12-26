import { DEFAULT_FRACTAL_CC, fractalProfiles, type FractalCcMap } from './fractal.ts';
import { quadCortexMini } from './quadCortex.ts';
import { tonexOnePlus, tonexPedal } from './tonex.ts';
import type { DeviceProfile } from './types.ts';

export type { DeviceProfile, Tab } from './types.ts';
export { DEFAULT_FRACTAL_CC, type FractalCcMap };

export const DEFAULT_PROFILE_ID = quadCortexMini.id;

/** 고를 수 있는 장비 목록. Fractal 은 사용자가 지정한 CC 번호를 반영한다 */
export const deviceProfiles = (fractalCc: FractalCcMap = DEFAULT_FRACTAL_CC): DeviceProfile[] => [
  quadCortexMini,
  ...fractalProfiles(fractalCc),
  tonexPedal,
  tonexOnePlus,
];

export const findProfile = (profiles: readonly DeviceProfile[], id: string) =>
  profiles.find((p) => p.id === id) ?? profiles[0];
