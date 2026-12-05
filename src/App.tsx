import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { EditorView } from "@codemirror/view";
import type { AgGridReact } from "ag-grid-react";
import { FolderInput } from "lucide-react";
import type {
  ComparePair,
  CsvGridRow,
  CsvTable,
  CsvViewMode,
  EntryKind,
  FileKind,
  FileNode,
  JsonTransform,
  JsonViewMode,
  OpenTab,
  SaveState,
  SearchFocus,
  SearchMatch,
  ViewMode,
} from "./types/workspace";
import {
  ALL_FILE_KINDS,
  baseName,
  expandedPathsForFile,
  findNodeByPath,
  isPathInsideWorkspace,
  joinEntryPath,
  parentDir,
  resolveWorkspaceLink,
  supportedFileKind,
} from "./lib/paths";
import { parseCsvTable, serializeCsv } from "./lib/csv";
import { prettyJsonOrRaw, transformJson } from "./lib/json";
import { findInText, lineRange } from "./lib/search";
import {
  canStartCompare,
  getValidCompareTabs,
  isPathInComparePair,
  resolveComparePair,
} from "./lib/tabs";
import { normaliseShortcut } from "./lib/shortcuts";
import { DEFAULT_SIDEBAR_WIDTH } from "./lib/preferences";
import { DEMO_WORKSPACE_ROOT, isDemoMode } from "./lib/demoWorkspace";
import {
  chooseWorkspaceDirectory,
  createWorkspaceEntry,
  createWorkspaceWindow,
  currentDesktopWindow,
  deleteWorkspaceEntry,
  directoryExists,
  filterExistingDirectories,
  getStartupFile,
  isDesktopRuntime,
  readTextFile,
  renameWorkspaceEntry,
  resolveDropTarget,
  scanWorkspace,
  searchWorkspace,
  setDesktopWindowTitle,
  writeWorkspaceTextFile,
} from "./lib/desktop";
import { usePreferences } from "./hooks/usePreferences";
import { useUpdater } from "./hooks/useUpdater";
import { MainMenu } from "./components/chrome/MainMenu";
import { StatusBar } from "./components/chrome/StatusBar";
import { WelcomeView } from "./components/welcome/WelcomeView";
import { Sidebar } from "./components/workspace/Sidebar";
import { TabBar } from "./components/workspace/TabBar";
import {
  TabContextMenu,
  type TabContextMenuState,
} from "./components/workspace/TabContextMenu";
import { ContextMenu, type ContextMenuState } from "./components/workspace/ContextMenu";
import { EditorHeader } from "./components/workspace/EditorHeader";
import { EmptyEditorState } from "./components/editors/EmptyEditorState";
import { MarkdownEditor } from "./components/editors/MarkdownEditor";
import { SplitCompareView } from "./components/editors/SplitCompareView";
import { JsonTreeView } from "./components/editors/JsonTreeView";
import { PlainTextEditor } from "./components/editors/PlainTextEditor";
import { SettingsModal } from "./components/overlays/SettingsModal";
import { SearchModal } from "./components/overlays/SearchModal";
import { EntryModal } from "./components/overlays/EntryModal";
import { ConfirmDialog } from "./components/overlays/ConfirmDialog";
import { ErrorDialog } from "./components/overlays/ErrorDialog";

const LazyJsonEditor = lazy(() =>
  import("./components/editors/JsonEditor").then((mod) => ({ default: mod.JsonEditor })),
);
const LazyCsvEditor = lazy(() =>
  import("./components/editors/CsvEditor").then((mod) => ({ default: mod.CsvEditor })),
);

type PendingAction =
  | { type: "close-tab"; path: string }
  | { type: "close-tabs"; paths: string[] }
  | { type: "switch-workspace"; folder: string; fileToOpen?: string }
  | { type: "return-welcome" }
  | { type: "close-window" };

type EntryModalState =
  | { mode: "create"; parentPath: string }
  | { mode: "rename"; node: FileNode };

export function App() {
  const prefs = usePreferences();
  const { t } = prefs;

  const launchParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const demoEnabled = useMemo(() => !isDesktopRuntime() && isDemoMode(), []);

  const [maximized, setMaximized] = useState(false);
  const [root, setRoot] = useState<string | undefined>(() => {
    const paramRoot = launchParams.get("workspace");
    if (paramRoot) return paramRoot;
    if (demoEnabled && launchParams.get("open") === "1") return DEMO_WORKSPACE_ROOT;
    return undefined;
  });
  const [startupFilePath, setStartupFilePath] = useState<string | undefined>(() => {
    const paramFile = launchParams.get("file");
    if (paramFile) return paramFile;
    if (demoEnabled && launchParams.get("open") === "1") {
      return `${DEMO_WORKSPACE_ROOT}\\README.md`;
    }
    return undefined;
  });

  const [tree, setTree] = useState<FileNode[]>([]);
  const [kinds, setKinds] = useState<Set<FileKind>>(() => new Set(ALL_FILE_KINDS));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [draggingSidebar, setDraggingSidebar] = useState(false);
  const [dragHovering, setDragHovering] = useState(false);

  // Multi-Tab Document State
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activeTabPath, setActiveTabPath] = useState<string>();
  const [comparePair, setComparePair] = useState<ComparePair | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [fileHistory, setFileHistory] = useState<FileNode[]>([]);
  const [fileHistoryIndex, setFileHistoryIndex] = useState(-1);

  const [outlineOpen, setOutlineOpen] = useState(false);
  const [toolFeedback, setToolFeedback] = useState<string>();
  const [csvSearchCell, setCsvSearchCell] = useState<{ rowId: string; key: string }>();

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<"file" | "project" | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [pendingSearchFocus, setPendingSearchFocus] = useState<SearchFocus>();

  const [contextMenu, setContextMenu] = useState<ContextMenuState>();
  const [tabMenu, setTabMenu] = useState<TabContextMenuState>();
  const [entryModal, setEntryModal] = useState<EntryModalState>();
  const [deleteTarget, setDeleteTarget] = useState<FileNode>();
  const [pendingAction, setPendingAction] = useState<PendingAction>();
  const [errorMessage, setErrorMessage] = useState<string>();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const jsonEditorRef = useRef<ReactCodeMirrorRef>(null);
  const csvGridRef = useRef<AgGridReact<CsvGridRow>>(null);
  const tabsRef = useRef<OpenTab[]>(tabs);
  tabsRef.current = tabs;
  const rootRef = useRef<string | undefined>(root);
  rootRef.current = root;

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.node.path === activeTabPath),
    [activeTabPath, tabs],
  );
  const compareTabs = useMemo(
    () => getValidCompareTabs(tabs, comparePair),
    [comparePair, tabs],
  );
  const isComparingActive = Boolean(
    compareTabs && isPathInComparePair(comparePair, activeTabPath),
  );
  const current = activeTab?.node;
  const content = activeTab?.content ?? "";
  const isDirty = Boolean(activeTab && activeTab.content !== activeTab.savedContent);
  const dirtyTabs = useMemo(
    () => tabs.filter((tab) => tab.content !== tab.savedContent),
    [tabs],
  );
  const hasAnyDirty = dirtyTabs.length > 0;
  const hasAnyDirtyRef = useRef(false);
  hasAnyDirtyRef.current = hasAnyDirty;

  const allowNativeClose = useRef(false);
  const didCheckStartup = useRef(false);
  const feedbackTimerRef = useRef<number>();
  const savingPathsRef = useRef<Set<string>>(new Set());
  const recentFoldersRef = useRef<string[]>(prefs.recentFolders);
  recentFoldersRef.current = prefs.recentFolders;

  const {
    keepExistingRecentFolders,
    recordRecentFolder,
    removeRecentFolder,
  } = prefs;

  const updater = useUpdater(t, setErrorMessage);

  const pruneMissingRecentFolders = useCallback(async () => {
    const snapshot = recentFoldersRef.current;
    if (snapshot.length === 0) return;
    try {
      const existing = await filterExistingDirectories(snapshot);
      keepExistingRecentFolders(existing);
    } catch {
      // Ignore transient filesystem errors; opening still validates target existence.
    }
  }, [keepExistingRecentFolders]);

  const ensureFolderExists = useCallback(
    async (folder: string): Promise<boolean> => {
      try {
        const exists = await directoryExists(folder);
        if (exists) return true;
      } catch {
        // Fall through to missing folder error handling.
      }
      removeRecentFolder(folder);
      setErrorMessage(
        t("文件夹不存在或已被删除，已从历史记录中移除：{path}", { path: folder }),
      );
      return false;
    },
    [removeRecentFolder, t],
  );

  useEffect(() => {
    if (!root) {
      void pruneMissingRecentFolders();
    }
  }, [pruneMissingRecentFolders, root]);

  useEffect(() => {
    if (menuOpen) {
      void pruneMissingRecentFolders();
    }
  }, [menuOpen, pruneMissingRecentFolders]);

  useEffect(() => {
    if (root) return;
    const onFocus = () => {
      void pruneMissingRecentFolders();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [pruneMissingRecentFolders, root]);

  const showToolFeedback = useCallback((message: string) => {
    setToolFeedback(message);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setToolFeedback(undefined), 2600);
  }, []);

  const updateTabByPath = useCallback(
    (path: string, updaterFn: (tab: OpenTab) => OpenTab) => {
      setTabs((prev) =>
        prev.map((tab) => (tab.node.path === path ? updaterFn(tab) : tab)),
      );
    },
    [],
  );

  const updateActiveTab = useCallback(
    (updaterFn: (tab: OpenTab) => OpenTab) => {
      if (!activeTabPath) return;
      updateTabByPath(activeTabPath, updaterFn);
    },
    [activeTabPath, updateTabByPath],
  );

  const setActiveContent = useCallback(
    (nextContent: string) => {
      updateActiveTab((tab) => ({ ...tab, content: nextContent }));
    },
    [updateActiveTab],
  );

  useEffect(() => {
    if (demoEnabled && prefs.recentFolders.length === 0) {
      recordRecentFolder(DEMO_WORKSPACE_ROOT);
    }
  }, [demoEnabled, prefs.recentFolders.length, recordRecentFolder]);

  const rescan = useCallback(
    async (folder = root, selectedKinds = kinds) => {
      if (!folder) {
        setTree([]);
        return;
      }
      try {
        const result = await scanWorkspace(folder, [...selectedKinds]);
        setTree(result);
      } catch (reason) {
        const exists = await directoryExists(folder).catch(() => false);
        if (!exists) {
          removeRecentFolder(folder);
          if (!hasAnyDirtyRef.current && rootRef.current === folder) {
            setRoot(undefined);
            setTree([]);
            setTabs([]);
            setActiveTabPath(undefined);
            setComparePair(null);
            setTabMenu(undefined);
            setFileHistory([]);
            setFileHistoryIndex(-1);
            setSearchScope(null);
          }
          setErrorMessage(
            t("当前工作区文件夹不存在或已被删除：{path}", { path: folder }),
          );
          return;
        }
        setErrorMessage(t("无法打开文件：{reason}", { reason: String(reason) }));
      }
    },
    [kinds, removeRecentFolder, root, t],
  );

  useEffect(() => {
    void rescan();
  }, [rescan]);

  useEffect(() => {
    const parts: string[] = [];
    if (current?.name) parts.push(isDirty ? `• ${current.name}` : current.name);
    if (root) parts.push(baseName(root));
    parts.push("Folio");
    void setDesktopWindowTitle(parts.join(" — "));
  }, [current?.name, isDirty, root]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    const win = currentDesktopWindow();
    let unlisten: (() => void) | undefined;
    const sync = () => void win.isMaximized().then(setMaximized);
    sync();
    void win.onResized(sync).then((stop) => {
      unlisten = stop;
    });
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let active = true;
    let unlisten: (() => void) | undefined;
    void currentDesktopWindow()
      .onCloseRequested((event) => {
        if (allowNativeClose.current || !hasAnyDirtyRef.current) return;
        event.preventDefault();
        setPendingAction({ type: "close-window" });
      })
      .then((stop) => {
        if (!active) stop();
        else unlisten = stop;
      });
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Element;
      if (
        !target.closest(
          ".menu-popover, .welcome-brand-trigger, .sidebar-workspace-btn, .canvas-topbar-left",
        )
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Open or activate a document tab (never discards unsaved edits in other tabs!)
  const openFileInTab = useCallback(
    async (node: FileNode, recordHistory = true, nextHistoryIndex?: number) => {
      if (nextHistoryIndex !== undefined) {
        setFileHistoryIndex(nextHistoryIndex);
      }

      const existing = tabsRef.current.find((tab) => tab.node.path === node.path);
      if (existing) {
        setActiveTabPath(existing.node.path);
        setToolFeedback(undefined);
        setCsvSearchCell(undefined);
        if (recordHistory) {
          setFileHistory((prev) => {
            const base = prev.slice(0, fileHistoryIndex + 1);
            if (base.at(-1)?.path === node.path) return prev;
            const next = [...base, node].slice(-100);
            setFileHistoryIndex(next.length - 1);
            return next;
          });
        }
        return;
      }

      try {
        const raw = await readTextFile(node.path);
        const normalized = node.extension === "json" ? prettyJsonOrRaw(raw) : raw;
        const newTab: OpenTab = {
          node,
          content: normalized,
          savedContent: normalized,
          viewMode: prefs.textTypes.markdownView,
          jsonViewMode: "code",
          csvViewMode: "table",
          csvHasHeader: true,
        };
        setTabs((prev) =>
          prev.some((tab) => tab.node.path === node.path) ? prev : [...prev, newTab],
        );
        setActiveTabPath(node.path);
        setSaveState("idle");
        setToolFeedback(undefined);
        setCsvSearchCell(undefined);

        if (recordHistory) {
          setFileHistory((prev) => {
            const base = prev.slice(0, fileHistoryIndex + 1);
            if (base.at(-1)?.path === node.path) return prev;
            const next = [...base, node].slice(-100);
            setFileHistoryIndex(next.length - 1);
            return next;
          });
        }
      } catch (reason) {
        setErrorMessage(t("无法打开文件：{reason}", { reason: String(reason) }));
      }
    },
    [fileHistoryIndex, prefs.textTypes.markdownView, t],
  );

  const removeTabsNow = useCallback((paths: string[]) => {
    if (paths.length === 0) return;
    const removeSet = new Set(paths);
    setTabs((prev) => {
      const firstRemovedIdx = prev.findIndex((tab) => removeSet.has(tab.node.path));
      if (firstRemovedIdx < 0) return prev;
      const next = prev.filter((tab) => !removeSet.has(tab.node.path));
      setActiveTabPath((curr) => {
        if (curr && !removeSet.has(curr)) return curr;
        const fallback = next[Math.min(firstRemovedIdx, next.length - 1)];
        return fallback?.node.path;
      });
      return next;
    });
    setComparePair((prev) =>
      prev && (removeSet.has(prev[0]) || removeSet.has(prev[1])) ? null : prev,
    );
    setTabMenu((prev) => (prev && removeSet.has(prev.path) ? undefined : prev));
    setCsvSearchCell(undefined);
    setToolFeedback(undefined);
  }, []);

  const removeTabNow = useCallback(
    (path: string) => {
      removeTabsNow([path]);
    },
    [removeTabsNow],
  );

  const requestCloseTabs = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) return;
      const targetSet = new Set(paths);
      const dirtyTargets = tabsRef.current.filter(
        (tab) => targetSet.has(tab.node.path) && tab.content !== tab.savedContent,
      );
      if (dirtyTargets.length === 0) {
        removeTabsNow(paths);
        return;
      }
      if (paths.length === 1) {
        setPendingAction({ type: "close-tab", path: paths[0] });
        return;
      }
      setPendingAction({ type: "close-tabs", paths });
    },
    [removeTabsNow],
  );

  const requestCloseTab = useCallback(
    (path: string) => {
      requestCloseTabs([path]);
    },
    [requestCloseTabs],
  );

  const requestCloseOtherTabs = useCallback(
    (keepPath: string) => {
      const others = tabsRef.current
        .filter((tab) => tab.node.path !== keepPath)
        .map((tab) => tab.node.path);
      requestCloseTabs(others);
    },
    [requestCloseTabs],
  );

  const requestCloseAllTabs = useCallback(() => {
    const all = tabsRef.current.map((tab) => tab.node.path);
    requestCloseTabs(all);
  }, [requestCloseTabs]);

  const handleToggleCompareTab = useCallback(
    (targetPath: string) => {
      if (isPathInComparePair(comparePair, targetPath)) {
        setComparePair(null);
        return;
      }
      if (!canStartCompare(tabsRef.current, targetPath)) return;
      const pair = resolveComparePair(tabsRef.current, targetPath);
      if (!pair) return;
      setComparePair(pair);
      setActiveTabPath(targetPath);
      setOutlineOpen(false);
      setToolFeedback(undefined);
    },
    [comparePair],
  );

  const handleSwapComparePanes = useCallback(() => {
    setComparePair((prev) => {
      if (!prev) return prev;
      const [leftPath, rightPath] = prev;
      setTabs((currTabs) => {
        const leftIdx = currTabs.findIndex((tab) => tab.node.path === leftPath);
        const rightIdx = currTabs.findIndex((tab) => tab.node.path === rightPath);
        if (leftIdx < 0 || rightIdx < 0) return currTabs;
        const copy = [...currTabs];
        [copy[leftIdx], copy[rightIdx]] = [copy[rightIdx], copy[leftIdx]];
        return copy;
      });
      return [rightPath, leftPath];
    });
  }, []);

  const enterWorkspace = useCallback(
    (folder: string, fileToOpen?: string) => {
      recordRecentFolder(folder);
      setRoot(folder);
      setTabs([]);
      setActiveTabPath(undefined);
      setComparePair(null);
      setTabMenu(undefined);
      setSaveState("idle");
      setFileHistory([]);
      setFileHistoryIndex(-1);
      setExpanded(fileToOpen ? expandedPathsForFile(fileToOpen) : new Set());
      setStartupFilePath(fileToOpen);
      setSearchScope(null);
      setContextMenu(undefined);
      setToolFeedback(undefined);
    },
    [recordRecentFolder],
  );

  useEffect(() => {
    if (root || didCheckStartup.current || !isDesktopRuntime()) return;
    didCheckStartup.current = true;
    void getStartupFile().then((file) => {
      if (file) {
        enterWorkspace(file.workspace, file.path);
      }
    });
  }, [enterWorkspace, root]);

  useEffect(() => {
    if (!root || !startupFilePath) return;
    const ext = supportedFileKind(startupFilePath);
    const targetPath = startupFilePath;
    setStartupFilePath(undefined);
    if (!ext) return;
    setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(targetPath)]));
    void openFileInTab(
      {
        name: baseName(targetPath),
        path: targetPath,
        is_dir: false,
        extension: ext,
      },
      true,
    );
  }, [openFileInTab, root, startupFilePath]);

  const requestSwitchWorkspace = useCallback(
    async (folder: string, fileToOpen?: string) => {
      if (!(await ensureFolderExists(folder))) return;
      if (hasAnyDirtyRef.current) {
        setPendingAction({ type: "switch-workspace", folder, fileToOpen });
        return;
      }
      enterWorkspace(folder, fileToOpen);
    },
    [ensureFolderExists, enterWorkspace],
  );

  // Native OS Drag-and-Drop (folders or supported files)
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let unlisten: (() => void) | undefined;

    void currentDesktopWindow()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setDragHovering(true);
          return;
        }
        if (payload.type === "leave") {
          setDragHovering(false);
          return;
        }
        if (payload.type === "drop") {
          setDragHovering(false);
          const firstPath = payload.paths[0];
          if (!firstPath) return;
          void resolveDropTarget(firstPath)
            .then((target) => {
              const currentRoot = rootRef.current;
              if (target.file && currentRoot && isPathInsideWorkspace(currentRoot, target.file)) {
                const ext = supportedFileKind(target.file);
                if (ext) {
                  setExpanded(
                    (prev) => new Set([...prev, ...expandedPathsForFile(target.file!)]),
                  );
                  void openFileInTab({
                    name: baseName(target.file),
                    path: target.file,
                    is_dir: false,
                    extension: ext,
                  });
                  return;
                }
              }
              void requestSwitchWorkspace(target.workspace, target.file ?? undefined);
            })
            .catch((reason) => {
              setErrorMessage(t("拖放打开失败：{reason}", { reason: String(reason) }));
            });
        }
      })
      .then((stop) => {
        unlisten = stop;
      });

    return () => unlisten?.();
  }, [openFileInTab, requestSwitchWorkspace, t]);

  const openWorkspaceInNewWindow = useCallback(
    async (folder: string, fileToOpen?: string) => {
      if (!(await ensureFolderExists(folder))) return;
      recordRecentFolder(folder);
      if (!isDesktopRuntime()) {
        if (demoEnabled) {
          await requestSwitchWorkspace(folder, fileToOpen);
          return;
        }
        setErrorMessage(
          t("“打开文件夹”需要在 Tauri 桌面应用中运行。请在项目目录执行 npm run tauri dev。"),
        );
        return;
      }
      try {
        const win = createWorkspaceWindow(
          `editor-${Date.now()}`,
          `/?workspace=${encodeURIComponent(folder)}${fileToOpen ? `&file=${encodeURIComponent(fileToOpen)}` : ""}`,
          `${baseName(folder)} — Folio`,
        );
        win.once("tauri://error", (event) => {
          setErrorMessage(t("无法创建新窗口：{reason}", { reason: String(event.payload) }));
        });
      } catch (reason) {
        setErrorMessage(t("无法创建新窗口：{reason}", { reason: String(reason) }));
      }
    },
    [demoEnabled, ensureFolderExists, recordRecentFolder, requestSwitchWorkspace, t],
  );

  const chooseFolder = useCallback(
    async (inNewWindow = false) => {
      if (!isDesktopRuntime()) {
        if (demoEnabled) {
          await requestSwitchWorkspace(
            DEMO_WORKSPACE_ROOT,
            `${DEMO_WORKSPACE_ROOT}\\README.md`,
          );
          return;
        }
        setErrorMessage(
          t("“打开文件夹”需要在 Tauri 桌面应用中运行。请在项目目录执行 npm run tauri dev。"),
        );
        return;
      }
      try {
        const picked = await chooseWorkspaceDirectory(t("打开文件夹"));
        if (typeof picked === "string") {
          if (inNewWindow) await openWorkspaceInNewWindow(picked);
          else await requestSwitchWorkspace(picked);
        }
      } catch (reason) {
        setErrorMessage(t("无法打开文件夹选择器：{reason}", { reason: String(reason) }));
      }
    },
    [demoEnabled, openWorkspaceInNewWindow, requestSwitchWorkspace, t],
  );

  const finishCloseWindow = useCallback(() => {
    if (!isDesktopRuntime()) return;
    allowNativeClose.current = true;
    const win = currentDesktopWindow();
    void win.destroy().catch(() => win.close());
  }, []);

  const requestCloseWindow = useCallback(() => {
    if (hasAnyDirtyRef.current) {
      setPendingAction({ type: "close-window" });
      return;
    }
    finishCloseWindow();
  }, [finishCloseWindow]);

  const requestReturnWelcome = useCallback(() => {
    if (hasAnyDirtyRef.current) {
      setPendingAction({ type: "return-welcome" });
      return;
    }
    setRoot(undefined);
    setTree([]);
    setTabs([]);
    setActiveTabPath(undefined);
    setComparePair(null);
    setTabMenu(undefined);
    setFileHistory([]);
    setFileHistoryIndex(-1);
    setSearchScope(null);
  }, []);

  const saveTabByPath = useCallback(
    async (path: string, silent = false): Promise<boolean> => {
      const currentRoot = rootRef.current;
      const target = tabsRef.current.find((tab) => tab.node.path === path);
      if (!currentRoot || !target) return true;
      if (target.content === target.savedContent) return true;
      if (savingPathsRef.current.has(path)) return false;

      const snapshot = target.content;
      savingPathsRef.current.add(path);
      setSaveState("saving");
      try {
        await writeWorkspaceTextFile(currentRoot, path, snapshot);
        updateTabByPath(path, (tab) => ({ ...tab, savedContent: snapshot }));
        setSaveState("saved");
        window.setTimeout(() => setSaveState("idle"), 1500);
        return true;
      } catch (reason) {
        setSaveState("idle");
        if (!silent) {
          setErrorMessage(t("保存失败：{reason}", { reason: String(reason) }));
        }
        return false;
      } finally {
        savingPathsRef.current.delete(path);
      }
    },
    [t, updateTabByPath],
  );

  const saveCurrent = useCallback(async (): Promise<boolean> => {
    if (!activeTabPath) return true;
    return saveTabByPath(activeTabPath);
  }, [activeTabPath, saveTabByPath]);

  const saveTabsByPaths = useCallback(
    async (paths: string[]): Promise<boolean> => {
      const targetSet = new Set(paths);
      const dirty = tabsRef.current.filter(
        (tab) => targetSet.has(tab.node.path) && tab.content !== tab.savedContent,
      );
      for (const tab of dirty) {
        const ok = await saveTabByPath(tab.node.path);
        if (!ok) return false;
      }
      return true;
    },
    [saveTabByPath],
  );

  const saveAllDirtyTabs = useCallback(async (): Promise<boolean> => {
    const dirty = tabsRef.current.filter((tab) => tab.content !== tab.savedContent);
    for (const tab of dirty) {
      const ok = await saveTabByPath(tab.node.path);
      if (!ok) return false;
    }
    return true;
  }, [saveTabByPath]);

  // Optional debounced Auto-Save for active dirty tab
  useEffect(() => {
    if (!prefs.textTypes.autoSave || !root || !activeTab) return;
    if (activeTab.content === activeTab.savedContent) return;
    const targetPath = activeTab.node.path;
    const timer = window.setTimeout(() => {
      void saveTabByPath(targetPath, true);
    }, prefs.textTypes.autoSaveDelayMs);
    return () => window.clearTimeout(timer);
  }, [
    activeTab?.content,
    activeTab?.node.path,
    activeTab?.savedContent,
    prefs.textTypes.autoSave,
    prefs.textTypes.autoSaveDelayMs,
    root,
    saveTabByPath,
  ]);

  const executePendingAction = useCallback(() => {
    const action = pendingAction;
    setPendingAction(undefined);
    if (!action) return;
    if (action.type === "close-tab") {
      removeTabNow(action.path);
    } else if (action.type === "close-tabs") {
      removeTabsNow(action.paths);
    } else if (action.type === "switch-workspace") {
      enterWorkspace(action.folder, action.fileToOpen);
    } else if (action.type === "return-welcome") {
      setRoot(undefined);
      setTree([]);
      setTabs([]);
      setActiveTabPath(undefined);
      setComparePair(null);
      setTabMenu(undefined);
      setFileHistory([]);
      setFileHistoryIndex(-1);
      setSearchScope(null);
    } else if (action.type === "close-window") {
      finishCloseWindow();
    }
  }, [enterWorkspace, finishCloseWindow, pendingAction, removeTabNow, removeTabsNow]);

  const saveAndExecutePending = useCallback(async () => {
    if (!pendingAction) return;
    const ok =
      pendingAction.type === "close-tab"
        ? await saveTabByPath(pendingAction.path)
        : pendingAction.type === "close-tabs"
          ? await saveTabsByPaths(pendingAction.paths)
          : await saveAllDirtyTabs();
    if (ok) {
      executePendingAction();
    }
  }, [executePendingAction, pendingAction, saveAllDirtyTabs, saveTabByPath, saveTabsByPaths]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return;
      const key = normaliseShortcut(event);

      if (activeTabPath && key === "Ctrl+S") {
        event.preventDefault();
        void saveCurrent();
        return;
      }

      if (activeTabPath && key === "Ctrl+W") {
        event.preventDefault();
        requestCloseTab(activeTabPath);
        return;
      }

      if (tabsRef.current.length > 1 && (key === "Ctrl+Tab" || key === "Ctrl+Shift+Tab")) {
        event.preventDefault();
        const list = tabsRef.current;
        const currIdx = list.findIndex((tab) => tab.node.path === activeTabPath);
        const step = key === "Ctrl+Shift+Tab" ? -1 : 1;
        const nextTab = list[(currIdx + step + list.length) % list.length];
        if (nextTab) setActiveTabPath(nextTab.node.path);
        return;
      }

      if (key === "Ctrl+," || key === "Ctrl+Alt+S") {
        event.preventDefault();
        setMenuOpen(false);
        setSettingsOpen(true);
        return;
      }

      if (root && key === "Ctrl+B") {
        event.preventDefault();
        setSidebarVisible((v) => !v);
        return;
      }

      if (root && prefs.shortcuts.find && key === prefs.shortcuts.find) {
        event.preventDefault();
        setSearchScope(current ? "file" : "project");
        setSearchQuery("");
        setSearchMatches([]);
        return;
      }

      if (root && prefs.shortcuts.projectFind && key === prefs.shortcuts.projectFind) {
        event.preventDefault();
        setSearchScope("project");
        setSearchQuery("");
        setSearchMatches([]);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTabPath,
    current,
    prefs.shortcuts.find,
    prefs.shortcuts.projectFind,
    requestCloseTab,
    root,
    saveCurrent,
    settingsOpen,
  ]);

  const viewMode: ViewMode = activeTab?.viewMode ?? prefs.textTypes.markdownView;
  const jsonViewMode: JsonViewMode = activeTab?.jsonViewMode ?? "code";
  const csvViewMode: CsvViewMode = activeTab?.csvViewMode ?? "table";
  const csvHasHeader = activeTab?.csvHasHeader ?? true;

  const isCsv = current?.extension === "csv";
  const csvTable = useMemo<CsvTable | undefined>(
    () => (isCsv ? parseCsvTable(content, csvHasHeader, prefs.locale) : undefined),
    [content, csvHasHeader, isCsv, prefs.locale],
  );

  const writeCsv = useCallback(
    (table: CsvTable, rows = table.rows, header = csvHasHeader) => {
      setActiveContent(serializeCsv(table, rows, header));
    },
    [csvHasHeader, setActiveContent],
  );

  const handleAddCsvRow = () => {
    if (!csvTable) return;
    const blankRow = Object.fromEntries([
      ["__rowId", `row-${Date.now()}`],
      ...csvTable.keys.map((key) => [key, ""]),
    ]) as CsvGridRow;
    writeCsv(csvTable, [...csvTable.rows, blankRow]);
    showToolFeedback(t("已添加空白行"));
  };

  const handleDeleteCsvRows = () => {
    if (!csvTable) return;
    const selected = csvGridRef.current?.api.getSelectedRows() ?? [];
    if (!selected.length) {
      showToolFeedback(t("请先选择要删除的行"));
      return;
    }
    const ids = new Set(selected.map((row) => row.__rowId));
    writeCsv(
      csvTable,
      csvTable.rows.filter((row) => !ids.has(row.__rowId)),
    );
    showToolFeedback(t("已删除 {count} 行", { count: selected.length }));
  };

  const handleFormatCsv = () => {
    if (!csvTable) return;
    writeCsv(csvTable);
    showToolFeedback(
      t("已规范化（{delimiter} 分隔）", {
        delimiter: csvTable.delimiter === "\t" ? "Tab" : csvTable.delimiter,
      }),
    );
  };

  const handleJsonAction = (action: JsonTransform) => {
    try {
      const next = transformJson(content, action);
      if (action === "validate") {
        showToolFeedback(t("JSON 格式有效"));
        return;
      }
      setActiveContent(next);
      const msgKey =
        action === "format"
          ? "已格式化"
          : action === "minify"
            ? "已压缩"
            : action === "escape"
              ? "已转义"
              : "已去转义";
      showToolFeedback(t(msgKey));
    } catch (reason) {
      setErrorMessage(t("JSON 操作失败：{reason}", { reason: String(reason) }));
    }
  };

  const handleSubmitEntry = async (name: string, kind: EntryKind) => {
    if (!root || !entryModal) return;
    try {
      if (entryModal.mode === "create") {
        const targetPath = joinEntryPath(entryModal.parentPath, name, kind);
        await createWorkspaceEntry(root, targetPath, kind === "folder");
        setEntryModal(undefined);
        await rescan();
        setExpanded(
          (prev) => new Set([...prev, ...expandedPathsForFile(targetPath), entryModal.parentPath]),
        );
        if (kind !== "folder") {
          void openFileInTab({
            name: baseName(targetPath),
            path: targetPath,
            is_dir: false,
            extension: kind,
          });
        }
      } else {
        const openTab = tabsRef.current.find((tab) => tab.node.path === entryModal.node.path);
        if (openTab && openTab.content !== openTab.savedContent) {
          setErrorMessage(t("请先保存或放弃当前文件的更改，再重命名。"));
          return;
        }
        const nextPath = await renameWorkspaceEntry(root, entryModal.node.path, name);
        const nextExt = entryModal.node.is_dir ? undefined : supportedFileKind(nextPath);
        const nextName = baseName(nextPath);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.node.path === entryModal.node.path
              ? { ...tab, node: { ...tab.node, path: nextPath, name: nextName, extension: nextExt } }
              : tab,
          ),
        );
        if (activeTabPath === entryModal.node.path) {
          setActiveTabPath(nextPath);
        }
        setComparePair((prev) => {
          if (!prev) return prev;
          const nextLeft = prev[0] === entryModal.node.path ? nextPath : prev[0];
          const nextRight = prev[1] === entryModal.node.path ? nextPath : prev[1];
          return nextLeft === prev[0] && nextRight === prev[1]
            ? prev
            : [nextLeft, nextRight];
        });
        setFileHistory((items) =>
          items.map((item) =>
            item.path === entryModal.node.path
              ? { ...item, path: nextPath, name: nextName, extension: nextExt }
              : item,
          ),
        );
        setEntryModal(undefined);
        await rescan();
      }
    } catch (reason) {
      setErrorMessage(t("文件操作失败：{reason}", { reason: String(reason) }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!root || !deleteTarget) return;
    const openTab = tabsRef.current.find((tab) => tab.node.path === deleteTarget.path);
    if (openTab && openTab.content !== openTab.savedContent) {
      setErrorMessage(t("请先保存或放弃当前文件的更改，再删除。"));
      return;
    }
    try {
      await deleteWorkspaceEntry(root, deleteTarget.path);
      if (openTab) removeTabNow(deleteTarget.path);
      setFileHistory((items) => items.filter((item) => item.path !== deleteTarget.path));
      setDeleteTarget(undefined);
      await rescan();
    } catch (reason) {
      setErrorMessage(t("文件操作失败：{reason}", { reason: String(reason) }));
    }
  };

  const runSearch = useCallback(async () => {
    if (!searchScope || !searchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    if (searchScope === "file") {
      setSearchMatches(findInText(content, searchQuery, current?.path ?? ""));
    } else if (root) {
      try {
        const matches = await searchWorkspace(root, [...kinds], searchQuery);
        setSearchMatches(matches);
      } catch {
        setSearchMatches([]);
      }
    }
  }, [content, current?.path, kinds, root, searchQuery, searchScope]);

  useEffect(() => {
    if (!searchScope) return;
    const timer = window.setTimeout(() => {
      void runSearch();
    }, 130);
    return () => window.clearTimeout(timer);
  }, [runSearch, searchScope]);

  const handleSelectSearchMatch = (match: SearchMatch) => {
    const target = match.path ? findNodeByPath(tree, match.path) : current;
    if (!target) {
      setErrorMessage(t("找不到该搜索结果对应的文件，请刷新工作区后重试。"));
      return;
    }
    setPendingSearchFocus({ path: target.path, line: match.line, query: searchQuery });
    setSearchScope(null);
    if (target.path !== current?.path) {
      setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(target.path)]));
      void openFileInTab(target);
    }
  };

  useEffect(() => {
    if (!pendingSearchFocus || current?.path !== pendingSearchFocus.path) return;
    const { start, end } = lineRange(content, pendingSearchFocus.line);
    const lineText = content.slice(start, end).replace(/\r$/, "");
    const matchOffset = lineText
      .toLocaleLowerCase()
      .indexOf(pendingSearchFocus.query.toLocaleLowerCase());
    const from = start + Math.max(0, matchOffset);
    const to = from + Math.max(1, pendingSearchFocus.query.length);

    if (current?.extension === "csv" && csvViewMode === "table") {
      const rowIndex = pendingSearchFocus.line - (csvHasHeader ? 2 : 1);
      const row = csvTable?.rows[rowIndex];
      const key = row
        ? csvTable?.keys.find((col) =>
            row[col]
              ?.toLocaleLowerCase()
              .includes(pendingSearchFocus.query.toLocaleLowerCase()),
          )
        : undefined;
      if (row && key) {
        setCsvSearchCell({ rowId: row.__rowId, key });
        requestAnimationFrame(() => {
          const api = csvGridRef.current?.api;
          api?.ensureIndexVisible(rowIndex, "middle");
          api?.ensureColumnVisible(key, "middle");
          api?.setFocusedCell(rowIndex, key);
        });
      } else {
        showToolFeedback(
          t(rowIndex < 0 ? "命中表头，已保留搜索结果" : "未能定位到对应单元格"),
        );
      }
    } else {
      setCsvSearchCell(undefined);
      if (isComparingActive) {
        setComparePair(null);
      }
      if (current?.extension === "md" && viewMode === "preview") {
        updateActiveTab((tab) => ({ ...tab, viewMode: "split" }));
      }
      if (current?.extension === "json" && jsonViewMode === "tree") {
        updateActiveTab((tab) => ({ ...tab, jsonViewMode: "code" }));
      }
      requestAnimationFrame(() => {
        if (current?.extension === "json") {
          const view = jsonEditorRef.current?.view;
          view?.dispatch({
            selection: { anchor: from, head: to },
            effects: EditorView.scrollIntoView(from, { y: "center" }),
          });
          view?.focus();
        } else {
          const editor = textareaRef.current;
          editor?.focus();
          editor?.setSelectionRange(from, to);
        }
      });
    }
    setPendingSearchFocus(undefined);
  }, [
    content,
    csvHasHeader,
    csvTable,
    csvViewMode,
    current?.extension,
    current?.path,
    isComparingActive,
    jsonViewMode,
    pendingSearchFocus,
    showToolFeedback,
    t,
    updateActiveTab,
    viewMode,
  ]);

  const handleStartSidebarResize = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDraggingSidebar(true);
    const startX = event.clientX;
    const startWidth = prefs.sidebarWidth;

    const onMove = (moveEvent: MouseEvent) => {
      prefs.setSidebarWidth(startWidth + (moveEvent.clientX - startX));
    };
    const onUp = () => {
      setDraggingSidebar(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleOpenMarkdownLinkFrom = (sourcePath: string, href: string) => {
    const targetPath = resolveWorkspaceLink(sourcePath, href);
    const ext = supportedFileKind(targetPath);
    if (!ext) return;
    setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(targetPath)]));
    void openFileInTab({
      name: baseName(targetPath),
      path: targetPath,
      is_dir: false,
      extension: ext,
    });
  };

  const handleOpenMarkdownLink = (href: string) => {
    if (!current) return;
    handleOpenMarkdownLinkFrom(current.path, href);
  };

  const openSearchModal = () => {
    setSearchScope(current ? "file" : "project");
    setSearchQuery("");
    setSearchMatches([]);
  };

  const toggleLocale = () => {
    prefs.setLocale(prefs.locale === "zh-CN" ? "en-US" : "zh-CN");
  };

  const shellStyle = {
    "--editor-font": prefs.appearance.fontFamily,
    "--editor-font-size": `${prefs.appearance.fontSize}px`,
    "--editor-line-height": String(prefs.appearance.lineHeight),
  } as CSSProperties;

  const pendingDirtyCount = useMemo(() => {
    if (!pendingAction) return 0;
    if (pendingAction.type === "close-tab") return 1;
    if (pendingAction.type === "close-tabs") {
      const targetSet = new Set(pendingAction.paths);
      return dirtyTabs.filter((tab) => targetSet.has(tab.node.path)).length;
    }
    return dirtyTabs.length;
  }, [dirtyTabs, pendingAction]);

  const pendingIsMultiDirty = pendingDirtyCount > 1;

  return (
    <div className="app-shell" data-theme={prefs.resolvedTheme} style={shellStyle}>
      {!root ? (
        <WelcomeView
          recentFolders={prefs.recentFolders}
          themePreference={prefs.appearance.theme}
          menuOpen={menuOpen}
          maximized={maximized}
          onToggleMenu={() => setMenuOpen((open) => !open)}
          onChooseFolder={() => void chooseFolder(false)}
          onOpenRecent={(folder) => void requestSwitchWorkspace(folder)}
          onOpenRecentNewWindow={(folder) => void openWorkspaceInNewWindow(folder)}
          onRemoveRecent={prefs.removeRecentFolder}
          onClearRecent={prefs.clearRecentFolders}
          onSelectTheme={prefs.setTheme}
          onOpenSettings={() => {
            setMenuOpen(false);
            setSettingsOpen(true);
          }}
          onCloseWindow={requestCloseWindow}
          t={t}
        />
      ) : (
        <div className="workspace-shell">
          {sidebarVisible && (
            <>
              <Sidebar
                workspaceName={baseName(root)}
                width={prefs.sidebarWidth}
                nodes={tree}
                expanded={expanded}
                activePath={current?.path}
                contextNodePath={contextMenu?.node.path}
                kinds={kinds}
                canGoBack={fileHistoryIndex > 0}
                canGoForward={fileHistoryIndex < fileHistory.length - 1}
                menuOpen={menuOpen}
                findShortcut={prefs.shortcuts.find}
                themePreference={prefs.appearance.theme}
                locale={prefs.locale}
                onToggleMenu={() => setMenuOpen((open) => !open)}
                onCollapseSidebar={() => setSidebarVisible(false)}
                onOpenSearch={openSearchModal}
                onHistory={(direction) => {
                  const nextIdx = fileHistoryIndex + direction;
                  const target = fileHistory[nextIdx];
                  if (target) void openFileInTab(target, false, nextIdx);
                }}
                onToggleKind={(kind) =>
                  setKinds((prev) => {
                    const next = new Set(prev);
                    if (next.has(kind)) next.delete(kind);
                    else next.add(kind);
                    return next;
                  })
                }
                onLocateActive={() => {
                  if (current) {
                    setExpanded(
                      (prev) => new Set([...prev, ...expandedPathsForFile(current.path)]),
                    );
                  }
                }}
                onNewEntry={() => setEntryModal({ mode: "create", parentPath: root })}
                onToggleDir={(path) =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (next.has(path)) next.delete(path);
                    else next.add(path);
                    return next;
                  })
                }
                onOpenFile={(node) => void openFileInTab(node)}
                onOpenContextMenu={(node, x, y) => setContextMenu({ node, x, y })}
                onSelectTheme={prefs.setTheme}
                onToggleLocale={toggleLocale}
                onOpenSettings={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
                t={t}
              />
              <div
                className={`resize-handle ${draggingSidebar ? "is-dragging" : ""}`}
                role="separator"
                aria-orientation="vertical"
                onMouseDown={handleStartSidebarResize}
                onDoubleClick={() => prefs.setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
              />
            </>
          )}

          <div className={`canvas-frame ${!sidebarVisible ? "is-full" : ""}`}>
            <main className="canvas-sheet">
              <EditorHeader
                workspaceRoot={root}
                currentPath={current?.path}
                fileKind={current?.extension}
                sidebarVisible={sidebarVisible}
                menuOpen={menuOpen}
                maximized={maximized}
                viewMode={viewMode}
                compareMode={isComparingActive}
                outlineOpen={outlineOpen}
                jsonViewMode={jsonViewMode}
                csvViewMode={csvViewMode}
                toolFeedback={toolFeedback}
                isDirty={isDirty}
                saveState={saveState}
                onExpandSidebar={() => setSidebarVisible(true)}
                onToggleMenu={() => setMenuOpen((open) => !open)}
                onOpenSearch={openSearchModal}
                onOpenSettings={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
                onSave={() => void saveCurrent()}
                onMarkdownMode={(mode) => {
                  if (isComparingActive && mode !== "preview") return;
                  updateActiveTab((tab) => ({ ...tab, viewMode: mode }));
                }}
                onExitCompare={() => setComparePair(null)}
                onToggleOutline={() => setOutlineOpen((open) => !open)}
                onJsonViewMode={(mode) => {
                  if (isComparingActive && mode !== "tree") return;
                  updateActiveTab((tab) => ({ ...tab, jsonViewMode: mode }));
                }}
                onCsvViewMode={(mode) => {
                  if (isComparingActive && mode !== "table") return;
                  updateActiveTab((tab) => ({ ...tab, csvViewMode: mode }));
                }}
                onCloseWindow={requestCloseWindow}
                t={t}
              />

              <TabBar
                tabs={tabs}
                activePath={activeTabPath}
                comparePair={compareTabs ? comparePair : null}
                onSelectTab={(path) => {
                  setActiveTabPath(path);
                  setToolFeedback(undefined);
                  setCsvSearchCell(undefined);
                }}
                onCloseTab={requestCloseTab}
                onOpenTabMenu={(path, x, y) => {
                  setContextMenu(undefined);
                  setMenuOpen(false);
                  setTabMenu({ path, x, y });
                }}
                t={t}
              />

              {!current ? (
                <EmptyEditorState
                  onNewEntry={() => setEntryModal({ mode: "create", parentPath: root })}
                  onOpenSearch={() => {
                    setSearchScope("project");
                    setSearchQuery("");
                    setSearchMatches([]);
                  }}
                  t={t}
                />
              ) : isComparingActive && compareTabs ? (
                <SplitCompareView
                  leftTab={compareTabs[0]}
                  rightTab={compareTabs[1]}
                  activePath={activeTabPath}
                  workspaceRoot={root}
                  locale={prefs.locale}
                  onFocusPane={(path) => {
                    if (activeTabPath !== path) {
                      setActiveTabPath(path);
                      setToolFeedback(undefined);
                    }
                  }}
                  onOpenLink={handleOpenMarkdownLinkFrom}
                  onSwapPanes={handleSwapComparePanes}
                  onExitCompare={() => setComparePair(null)}
                  onNotify={showToolFeedback}
                  t={t}
                />
              ) : current.extension === "md" ? (
                <MarkdownEditor
                  value={content}
                  viewMode={viewMode}
                  outlineOpen={outlineOpen}
                  syncScroll={prefs.textTypes.markdownSyncScroll}
                  onCloseOutline={() => setOutlineOpen(false)}
                  onChange={setActiveContent}
                  onOpenLink={handleOpenMarkdownLink}
                  textareaRef={textareaRef}
                  t={t}
                />
              ) : current.extension === "json" ? (
                jsonViewMode === "tree" ? (
                  <JsonTreeView
                    value={content}
                    onSwitchToCode={() =>
                      updateActiveTab((tab) => ({ ...tab, jsonViewMode: "code" }))
                    }
                    onNotify={showToolFeedback}
                    t={t}
                  />
                ) : (
                  <Suspense fallback={<div className="editor-empty"><p>{t("加载编辑器…")}</p></div>}>
                    <LazyJsonEditor
                      value={content}
                      resolvedTheme={prefs.resolvedTheme}
                      onChange={(value) => {
                        setActiveContent(value);
                        setToolFeedback(undefined);
                      }}
                      onAction={handleJsonAction}
                      editorRef={jsonEditorRef}
                      t={t}
                    />
                  </Suspense>
                )
              ) : current.extension === "csv" && csvViewMode === "table" && csvTable ? (
                <Suspense fallback={<div className="editor-empty"><p>{t("加载编辑器…")}</p></div>}>
                  <LazyCsvEditor
                    table={csvTable}
                    resolvedTheme={prefs.resolvedTheme}
                    fontFamily={prefs.appearance.fontFamily}
                    fontSize={prefs.appearance.fontSize}
                    hasHeader={csvHasHeader}
                    searchHighlightCell={csvSearchCell}
                    gridRef={csvGridRef}
                    onRowsChange={(rows) => {
                      writeCsv(csvTable, rows);
                      setToolFeedback(undefined);
                    }}
                    onToggleHeader={() =>
                      updateActiveTab((tab) => ({
                        ...tab,
                        csvHasHeader: !tab.csvHasHeader,
                      }))
                    }
                    onFormatCsv={handleFormatCsv}
                    onAddRow={handleAddCsvRow}
                    onDeleteRows={handleDeleteCsvRows}
                    t={t}
                  />
                </Suspense>
              ) : (
                <PlainTextEditor
                  value={content}
                  onChange={setActiveContent}
                  textareaRef={textareaRef}
                  t={t}
                />
              )}

              <StatusBar
                fileKind={current?.extension}
                content={content}
                csvTable={csvTable}
                isDirty={isDirty}
                saveState={saveState}
                autoSaveEnabled={prefs.textTypes.autoSave}
                showQuickControls={!sidebarVisible}
                themePreference={prefs.appearance.theme}
                locale={prefs.locale}
                onCycleTheme={prefs.cycleTheme}
                onToggleLocale={toggleLocale}
                t={t}
              />
            </main>
          </div>
        </div>
      )}

      {dragHovering && (
        <div className="drop-overlay" role="status" aria-live="polite">
          <div className="drop-overlay-card">
            <span className="drop-overlay-icon">
              <FolderInput size={26} strokeWidth={1.8} />
            </span>
            <h2>{t("松开即可打开文件或文件夹")}</h2>
            <p>{t("支持拖放文件夹或 .md / .json / .csv / .txt 文件")}</p>
          </div>
        </div>
      )}

      {menuOpen && (
        <MainMenu
          hasWorkspace={Boolean(root)}
          recentFolders={prefs.recentFolders}
          onNewEntry={() => {
            setMenuOpen(false);
            if (!root) {
              setErrorMessage(t("请先打开一个文件夹，再创建文件。"));
              return;
            }
            setEntryModal({ mode: "create", parentPath: root });
          }}
          onOpenFolder={() => {
            setMenuOpen(false);
            void chooseFolder(false);
          }}
          onOpenFolderNewWindow={() => {
            setMenuOpen(false);
            void chooseFolder(true);
          }}
          onOpenRecent={(folder) => {
            setMenuOpen(false);
            void requestSwitchWorkspace(folder);
          }}
          onReturnWelcome={() => {
            setMenuOpen(false);
            requestReturnWelcome();
          }}
          onOpenSettings={() => {
            setMenuOpen(false);
            setSettingsOpen(true);
          }}
          t={t}
        />
      )}

      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          onCreate={(node) => {
            const targetParent = node.is_dir ? node.path : parentDir(node.path);
            setEntryModal({ mode: "create", parentPath: targetParent });
          }}
          onRename={(node) => setEntryModal({ mode: "rename", node })}
          onDelete={(node) => setDeleteTarget(node)}
          onClose={() => setContextMenu(undefined)}
          t={t}
        />
      )}

      {tabMenu && (
        <TabContextMenu
          menu={tabMenu}
          isCompared={Boolean(compareTabs && isPathInComparePair(comparePair, tabMenu.path))}
          canCompare={canStartCompare(tabs, tabMenu.path)}
          compareDisabledReason={t(
            tabs.length < 2 ? "至少打开两个标签页才可对比" : "仅在阅读模式下可用",
          )}
          canCloseOthers={tabs.length > 1}
          onToggleCompare={handleToggleCompareTab}
          onCloseTab={requestCloseTab}
          onCloseOtherTabs={requestCloseOtherTabs}
          onCloseAllTabs={requestCloseAllTabs}
          onClose={() => setTabMenu(undefined)}
          t={t}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          locale={prefs.locale}
          appearance={prefs.appearance}
          textTypes={prefs.textTypes}
          shortcuts={prefs.shortcuts}
          recentCount={prefs.recentFolders.length}
          updateStatus={updater.status}
          updateVersion={updater.version}
          updateProgress={updater.downloadProgress}
          updateError={updater.errorDetail}
          updateProxy={updater.proxy}
          onChangeLocale={prefs.setLocale}
          onChangeTheme={prefs.setTheme}
          onChangeFontFamily={prefs.setFontFamily}
          onChangeFontSize={prefs.setFontSize}
          onChangeLineHeight={prefs.setLineHeight}
          onChangeMarkdownView={(mode) =>
            prefs.setTextTypes((prev) => ({ ...prev, markdownView: mode }))
          }
          onToggleMarkdownSyncScroll={(enabled) =>
            prefs.setTextTypes((prev) => ({ ...prev, markdownSyncScroll: enabled }))
          }
          onToggleAutoSave={(enabled) =>
            prefs.setTextTypes((prev) => ({ ...prev, autoSave: enabled }))
          }
          onChangeAutoSaveDelay={(delayMs) =>
            prefs.setTextTypes((prev) => ({ ...prev, autoSaveDelayMs: delayMs }))
          }
          onChangeShortcut={(key, value) =>
            prefs.setShortcuts((prev) => ({ ...prev, [key]: value }))
          }
          onClearRecent={prefs.clearRecentFolders}
          onChangeUpdateProxy={updater.setProxy}
          onCheckUpdates={() => void updater.checkForUpdates()}
          onCancelUpdateCheck={updater.cancelCheck}
          onInstallUpdate={() => void updater.installUpdate()}
          onClose={() => setSettingsOpen(false)}
          t={t}
        />
      )}

      {searchScope && (
        <SearchModal
          scope={searchScope}
          hasActiveFile={Boolean(current)}
          workspaceRoot={root}
          query={searchQuery}
          matches={searchMatches}
          onScopeChange={(nextScope) => {
            setSearchScope(nextScope);
            setSearchMatches([]);
          }}
          onQueryChange={setSearchQuery}
          onSearch={() => void runSearch()}
          onSelectMatch={handleSelectSearchMatch}
          onClose={() => setSearchScope(null)}
          t={t}
        />
      )}

      {entryModal && (
        <EntryModal
          mode={entryModal.mode}
          initialName={entryModal.mode === "rename" ? entryModal.node.name : ""}
          initialKind={
            entryModal.mode === "rename"
              ? entryModal.node.is_dir
                ? "folder"
                : entryModal.node.extension ?? "text"
              : "md"
          }
          onConfirm={(name, kind) => void handleSubmitEntry(name, kind)}
          onCancel={() => setEntryModal(undefined)}
          t={t}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t("删除")}
          message={t(
            deleteTarget.is_dir
              ? "确定删除文件夹「{name}」及其所有内容吗？此操作无法撤销。"
              : "确定删除文件「{name}」吗？此操作无法撤销。",
            { name: deleteTarget.name },
          )}
          confirmLabel={t("删除")}
          danger
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(undefined)}
          t={t}
        />
      )}

      {pendingAction && (
        <ConfirmDialog
          title={t("未保存的更改")}
          message={
            pendingIsMultiDirty
              ? t("有 {count} 个标签页包含未保存的更改，是否先全部保存？", {
                  count: pendingDirtyCount,
                })
              : t("当前文档有尚未保存的更改，是否先保存？")
          }
          confirmLabel={
            saveState === "saving"
              ? t("保存中…")
              : pendingAction.type === "close-window"
                ? t(pendingIsMultiDirty ? "保存全部并关闭" : "保存并关闭")
                : t(pendingIsMultiDirty ? "保存全部并继续" : "保存并继续")
          }
          secondaryLabel={
            pendingAction.type === "close-window" ? t("不保存并关闭") : t("不保存")
          }
          busy={saveState === "saving"}
          onConfirm={() => void saveAndExecutePending()}
          onSecondary={executePendingAction}
          onCancel={() => setPendingAction(undefined)}
          t={t}
        />
      )}

      {errorMessage && (
        <ErrorDialog
          message={errorMessage}
          onClose={() => setErrorMessage(undefined)}
          t={t}
        />
      )}
    </div>
  );
}
