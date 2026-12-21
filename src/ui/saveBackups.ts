import { backupFileText, BACKUP_SLOTS, type SaveBackup } from "../services/saveBackupFormat";
import { decodeRogueLabBackup, exportRogueLabBackup, restoreRogueLabBackup } from "../services/storage";

export function saveBackupPage() {
  return `<main class="page narrow"><div class="page-heading"><div><div class="eyebrow">RogueLab 本地进度</div><h2>存档与备份</h2></div><button type="button" data-action="home" class="subtle">← 返回营地</button></div>
    <section id="save-backup-panel" class="settings-panel">
      <p>RogueLab 此前保存在本站的进度照常保留。旧 GPT 站的档不在这里显示，也没有被移动或删除；仍可回原站查看。早期共用库里无法辨别来源的档不自动导入。</p>
      <button type="button" id="save-backup-export">导出本项目进度备份</button>
      <label for="save-backup-file">选择带有 RogueLab 标记的备份文件</label>
      <input type="file" id="save-backup-file" accept=".json,application/json">
      <p>只恢复到尚无进度的本项目，不替换任何当前档或备份。没有可辨来源的旧文件请原样保留。导出不含设置、自定义图片、AI 历史或验收档。</p>
      <section id="save-backup-preview" hidden><b>确认备份内容</b><ul id="save-backup-summary"></ul>
        <button type="button" class="primary" id="save-backup-restore">确认恢复到空存档</button>
      </section>
      <button type="button" id="save-backup-cancel" disabled>取消预览</button>
      <button type="button" id="save-backup-reload" hidden>重新载入并查看进度</button>
      <p id="save-backup-status" role="status" aria-live="polite"></p>
    </section>
  </main>`;
}
const labels = {
  run: "普通当前档", backup: "普通备份", "forest-sample-run": "森林样板当前档",
  "forest-sample-backup": "森林样板备份", profile: "远征档案（星级、星尘、记录和天赋）",
} as const;

export function bindSaveBackupPage(panel: HTMLElement, reload: () => void) {
  const get = <T extends HTMLElement>(id: string) => panel.querySelector<T>("#" + id)!;
  const input = get<HTMLInputElement>("save-backup-file");
  const exported = get<HTMLButtonElement>("save-backup-export");
  const apply = get<HTMLButtonElement>("save-backup-restore");
  const cancel = get<HTMLButtonElement>("save-backup-cancel");
  const reloadButton = get<HTMLButtonElement>("save-backup-reload");
  const preview = get("save-backup-preview"), summary = get("save-backup-summary");
  const status = get("save-backup-status");
  let generation = 0, pending: SaveBackup | undefined;
  let writing = false, restored = false;
  function message(s: string) { if (panel.isConnected) status.textContent = s; }
  const failure = (e: unknown) => message(e instanceof Error ? e.message : "无法处理这份备份；未更改进度。");
  function resetPreview(clearFile: boolean) {
    generation++;
    pending = undefined;
    preview.hidden = true;
    summary.replaceChildren();
    cancel.disabled = true;
    if (clearFile) input.value = "";
  }
  input.onchange = async () => {
    if (writing || restored) return;
    resetPreview(false);
    const file = input.files?.[0];
    if (!file) return;
    const request = generation;
    cancel.disabled = false;
    message("正在校验文件。尚未写入任何进度。");
    try {
      const snapshot = decodeRogueLabBackup(await backupFileText(file));
      if (request !== generation || !panel.isConnected) return;
      pending = snapshot;
      const lines = [snapshot.savedAt, ...BACKUP_SLOTS.flatMap(key => Object.hasOwn(snapshot.slots,key) ? [labels[key]] : [])];
      for (const text of lines) {
        const item = document.createElement("li");
        item.textContent = text;
        summary.append(item);
      }
      preview.hidden = false;
      message("校验通过。确认才会恢复；现在可以取消。");
    } catch (error) {
      if (request === generation && panel.isConnected) {
        resetPreview(true);
        failure(error);
      }
    }
  };
  cancel.onclick = () => {
    if (writing || restored) return;
    resetPreview(true);
    message("已取消预览，没有写入任何进度。");
  };
  exported.onclick = async () => {
    if (writing) return;
    exported.disabled = true;
    try {
      const backup = await exportRogueLabBackup();
      if (!panel.isConnected) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], {type:"application/json"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = "RogueLab-备份-" + backup.savedAt.slice(0,10) + ".json";
      try { link.click(); }
      finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      message("已发起备份下载；原进度保持不变。");
    } catch (error) { failure(error); }
    finally { exported.disabled = false; }
  };
  apply.onclick = async () => {
    if (!pending || writing || restored) return;
    writing = true;
    apply.disabled = true;
    input.disabled = true;
    cancel.disabled = true;
    message("正在恢复当前已确认的备份。");
    try {
      await restoreRogueLabBackup(pending);
      restored = true;
      resetPreview(true);
      reloadButton.hidden = false;
      message("已恢复本项目的进度。重新载入后即可查看，不影响旧站。");
    } catch (error) { failure(error); }
    finally {
      writing = false;
      if (!restored) { apply.disabled = false; input.disabled = false; cancel.disabled = false; }
    }
  };
  reloadButton.onclick = reload;
}
