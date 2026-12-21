import type { Profile, Run } from "../core/types";

export const SAVE_BACKUP_FORMAT = "roguelab-save-backup";
export const SAVE_BACKUP_PROJECT = "ngwglai/RogueLab";
export const MAX_SAVE_BACKUP_BYTES = 12 * 1024 * 1024;
export const BACKUP_SLOTS = ["run", "backup", "forest-sample-run", "forest-sample-backup", "profile"] as const;
export type BackupSlot = (typeof BACKUP_SLOTS)[number];
export type BackupRuns = Partial<Record<Exclude<BackupSlot,"profile">, Run>> & { profile?: Profile };
export interface SaveBackup {
  format: typeof SAVE_BACKUP_FORMAT;
  project: typeof SAVE_BACKUP_PROJECT;
  version: 1;
  savedAt: string;
  slots: BackupRuns;
}
export const foreignBackup = "此文件没有可识别的 RogueLab 备份标记。早期版本可能曾用旧共用库；请保留原文件，暂不导入。";
export const occupiedBackup = "RogueLab 已有本地进度，本次没有覆盖或混合。请先导出现在的进度；若要恢复另一份，建议使用新的浏览器配置。";
export const noBackup = "RogueLab 还没有可导出的本地进度。原站与早期版本的数据未被移动或删除。";
export const invalidBackup = "备份内容无效或不属于这个存档位置，没有写入任何进度。";
const overflowBackup = "备份文件超过 12 MiB，没有读取或写入任何进度。";
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x) &&
    (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
}
function isoDate(x: unknown): x is string {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)) return false;
  const time = new Date(x);
  return Number.isFinite(time.getTime()) && time.toISOString() === x;
}
export function makeBackupEnvelope(slots: BackupRuns, now = new Date()): SaveBackup {
  return {format: SAVE_BACKUP_FORMAT, project: SAVE_BACKUP_PROJECT, version: 1, savedAt: now.toISOString(), slots};
}
export function backupFields(x: unknown) {
  if (!object(x) || x.format !== SAVE_BACKUP_FORMAT || x.project !== SAVE_BACKUP_PROJECT)
    throw new Error(foreignBackup);
  if (!Object.keys(x).every(k => ["format","project","version","savedAt","slots"].includes(k)) ||
      x.version !== 1 || !isoDate(x.savedAt) || !object(x.slots) || !Object.keys(x.slots).length ||
      !Object.keys(x.slots).every(key => BACKUP_SLOTS.some(slot => slot === key)))
    throw new Error(invalidBackup);
  return {savedAt: x.savedAt, slots: x.slots};
}
export function checkBackupSize(text: string) {
  if (text.length > MAX_SAVE_BACKUP_BYTES || new TextEncoder().encode(text).length > MAX_SAVE_BACKUP_BYTES)
    throw new Error(overflowBackup);
}
export function backupJson(text: string) {
  checkBackupSize(text);
  try { return JSON.parse(text) as unknown; }
  catch { throw new Error(invalidBackup); }
}
export async function backupFileText(file: Pick<File,"size"|"text">) {
  if (file.size > MAX_SAVE_BACKUP_BYTES) throw new Error(overflowBackup);
  return file.text();
}
export function hasExistingProgress(values: readonly unknown[]) {
  return values.some(value => value !== undefined);
}
