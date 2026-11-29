import { useCallback, useRef, useState } from "react";
import type { UpdateStatus } from "../types/workspace";
import type { Translator } from "../lib/i18n";
import { checkForDesktopUpdate, isDesktopRuntime } from "../lib/desktop";

export function useUpdater(t: Translator, onError: (message: string) => void) {
  const pendingUpdate = useRef<Awaited<ReturnType<typeof checkForDesktopUpdate>>>(null);
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [version, setVersion] = useState<string>();

  const checkForUpdates = useCallback(async () => {
    if (!isDesktopRuntime()) {
      setStatus("error");
      onError(t("检查更新仅在已安装的 BetterMD 桌面应用中可用。"));
      return;
    }
    setStatus("checking");
    try {
      const update = await checkForDesktopUpdate();
      pendingUpdate.current = update;
      setVersion(update?.version);
      setStatus(update ? "available" : "current");
    } catch (reason) {
      setStatus("error");
      onError(t("检查更新失败：{reason}", { reason: String(reason) }));
    }
  }, [onError, t]);

  const installUpdate = useCallback(async () => {
    const update = pendingUpdate.current;
    if (!update) return;
    setStatus("installing");
    try {
      await update.downloadAndInstall();
    } catch (reason) {
      setStatus("error");
      onError(t("下载更新失败：{reason}", { reason: String(reason) }));
    }
  }, [onError, t]);

  return { status, version, checkForUpdates, installUpdate };
}
