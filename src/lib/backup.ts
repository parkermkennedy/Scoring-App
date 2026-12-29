import type { Data } from './types';
import { isRecord, isValidData } from './validate';

export const BACKUP_KIND = 'scorekeeper-backup';
export const BACKUP_VERSION = 2;

export type BackupSummary = { players: number; templates: number; games: number; exportedAt: number | null };
export type ParsedBackup = { ok: true; data: Data; summary: BackupSummary } | { ok: false; error: string };

/** Everything the app stores, as text that can be saved to a file and brought back later. */
export function makeBackup(data: Data, now: number = Date.now()): string {
  return JSON.stringify({ kind: BACKUP_KIND, version: BACKUP_VERSION, exportedAt: now, data }, null, 2);
}

export function backupFileName(now: number = Date.now()): string {
  return `scorekeeper-backup-${new Date(now).toISOString().slice(0, 10)}.json`;
}

/** Check that a file really is one of our backups before anything on the device is replaced. */
export function parseBackup(text: string): ParsedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file isn’t a Scorekeeper backup: it couldn’t be read.' };
  }
  if (!isRecord(parsed) || parsed.kind !== BACKUP_KIND || !isRecord(parsed.data)) {
    return { ok: false, error: 'That file isn’t a Scorekeeper backup.' };
  }
  if (typeof parsed.version !== 'number' || parsed.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of the app. Update the app and try again.' };
  }

  if (!isValidData(parsed.data)) {
    return { ok: false, error: 'This backup is damaged and can’t be restored.' };
  }

  return {
    ok: true,
    data: parsed.data,
    summary: {
      players: parsed.data.players.length,
      templates: parsed.data.templates.length,
      games: parsed.data.sessions.length,
      exportedAt: typeof parsed.exportedAt === 'number' ? parsed.exportedAt : null,
    },
  };
}
