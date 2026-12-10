import { useSyncExternalStore } from 'react';

import type { Settings, TextSize } from './types';

export const DEFAULT_SETTINGS: Settings = { theme: 'system', keepAwake: true, haptics: true, animations: true, homeView: 'tiles', textSize: 'standard' };

/**
 * The settings currently in force, held outside React so that plain functions
 * (such as the haptics helper) and every themed component can read them without a provider.
 * The store keeps this in step with what is saved on the device.
 */
let current: Settings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();

export function applySettings(next: Settings) {
  current = next;
  listeners.forEach((listener) => listener());
}

export const getSettings = () => current;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useAppliedSettings = () => useSyncExternalStore(subscribe, getSettings, getSettings);

const TEXT_SCALE: Record<TextSize, number> = { standard: 1, large: 1.2, larger: 1.4 };

/** How much to enlarge text by, from the text size setting. */
export const useTextScale = () => TEXT_SCALE[useAppliedSettings().textSize] ?? 1;
