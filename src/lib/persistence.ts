import { EMPTY, parseSaved } from './data';
import type { Data } from './types';

export const STORAGE_KEY = 'scoring-app/v1';

type TextStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

/**
 * Loads and saves everything the app keeps. Saving is refused until a load has succeeded,
 * so data that could not be read is never replaced with an empty app.
 */
export function createPersistence(storage: TextStorage) {
  let loaded = false;
  return {
    async load(): Promise<Data> {
      loaded = false;
      const raw = await storage.getItem(STORAGE_KEY);
      const data = raw ? parseSaved(raw) : EMPTY;
      loaded = true;
      return data;
    },
    async save(data: Data): Promise<void> {
      if (loaded) await storage.setItem(STORAGE_KEY, JSON.stringify(data));
    },
    /** The stored text exactly as it is, for handing to the user when it can't be loaded. */
    readRaw: () => storage.getItem(STORAGE_KEY),
    erase: () => storage.removeItem(STORAGE_KEY),
  };
}
