import type { AppConfig, PrecomputedState } from '../types/domain';

let appConfig: AppConfig | null = null;
let precomputed: PrecomputedState | null = null;

export function setAppConfig(cfg: AppConfig) {
  appConfig = cfg;
}

export function getAppConfig(): AppConfig {
  if (!appConfig) {
    throw new Error('AppConfig not initialised');
  }
  return appConfig;
}

export function setPrecomputedState(state: PrecomputedState) {
  precomputed = state;
}

export function getPrecomputedState(): PrecomputedState {
  if (!precomputed) {
    throw new Error('Precomputed state not initialised');
  }
  return precomputed;
}
