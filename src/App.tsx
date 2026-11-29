import {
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
import type {
  CsvGridRow,
  CsvTable,
  CsvViewMode,
  EntryKind,
  FileKind,
  FileNode,
  JsonTransform,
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
  joinEntryPath,
  parentDir,
  resolveWorkspaceLink,
  supportedFileKind,
} from "./lib/paths";
import { parseCsvTable, serializeCsv } from "./lib/csv";
import { prettyJsonOrRaw, transformJson } from "./lib/json";
import { findInText, lineRange } from "./lib/search";
import { normaliseShortcut } from "./lib/shortcuts";
import { DEFAULT_SIDEBAR_WIDTH } from "./lib/preferences";
import { DEMO_WORKSPACE_ROOT, isDemoMode } from "./lib/demoWorkspace";
import {
  chooseWorkspaceDirectory,
  createWorkspaceEntry,
  createWorkspaceWindow,
  currentDesktopWindow,
  deleteWorkspaceEntry,
  getStartupFile,
  isDesktopRuntime,
  readTextFile,
  renameWorkspaceEntry,
  scanWorkspace,
  searchWorkspace,
  setDesktopWindowTitle,
  writeWorkspaceTextFile,
} from "./lib/desktop";
import { usePreferences } from "./hooks/usePreferences";
import { useUpdater } from "./hooks/useUpdater";
import { TitleBar } from "./components/chrome/TitleBar";
import { MainMenu } from "./components/chrome/MainMenu";
import { StatusBar } from "./components/chrome/StatusBar";
import { WelcomeView } from "./components/welcome/WelcomeView";
import { Sidebar } from "./components/workspace/Sidebar";
import { ContextMenu, type ContextMenuState } from "./components/workspace/ContextMenu";
import { EditorHeader } from "./components/workspace/EditorHeader";
import { EmptyEditorState } from "./components/editors/EmptyEditorState";
import { MarkdownEditor } from "./components/editors/MarkdownEditor";
import { JsonEditor } from "./components/editors/JsonEditor";
import { CsvEditor } from "./components/editors/CsvEditor";
import { PlainTextEditor } from "./components/editors/PlainTextEditor";
import { SettingsModal } from "./components/overlays/SettingsModal";
import { SearchModal } from "./components/overlays/SearchModal";
import { EntryModal } from "./components/overlays/EntryModal";
import { ConfirmDialog } from "./components/overlays/ConfirmDialog";
import { ErrorDialog } from "./components/overlays/ErrorDialog";

type PendingAction =
  | { type: "open-file"; node: FileNode; recordHistory: boolean; historyIndex?: number }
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

  const [current, setCurrent] = useState<FileNode>();
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [fileHistory, setFileHistory] = useState<FileNode[]>([]);
  const [fileHistoryIndex, setFileHistoryIndex] = useState(-1);

  const [viewMode, setViewMode] = useState<ViewMode>(prefs.textTypes.markdownView);
  const [csvViewMode, setCsvViewMode] = useState<CsvViewMode>("table");
  const [csvHasHeader, setCsvHasHeader] = useState(true);
  const [toolFeedback, setToolFeedback] = useState<string>();
  const [csvSearchCell, setCsvSearchCell] = useState<{ rowId: string; key: string }>();

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<"file" | "project" | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [pendingSearchFocus, setPendingSearchFocus] = useState<SearchFocus>();

  const [contextMenu, setContextMenu] = useState<ContextMenuState>();
  const [entryModal, setEntryModal] = useState<EntryModalState>();
  const [deleteTarget, setDeleteTarget] = useState<FileNode>();
  const [pendingAction, setPendingAction] = useState<PendingAction>();
  const [errorMessage, setErrorMessage] = useState<string>();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const jsonEditorRef = useRef<ReactCodeMirrorRef>(null);
  const csvGridRef = useRef<AgGridReact<CsvGridRow>>(null);
  const dirtyRef = useRef(false);
  const allowNativeClose = useRef(false);
  const didCheckStartup = useRef(false);
  const feedbackTimerRef = useRef<number>();

  const isDirty = Boolean(current?.path && content !== savedContent);
  dirtyRef.current = isDirty;

  const updater = useUpdater(t, setErrorMessage);

  const showToolFeedback = useCallback((message: string) => {
    setToolFeedback(message);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setToolFeedback(undefined), 2600);
  }, []);

  // Seed demo recent folder when running in ?demo=1 preview mode
  useEffect(() => {
    if (demoEnabled && prefs.recentFolders.length === 0) {
      prefs.recordRecentFolder(DEMO_WORKSPACE_ROOT);
    }
  }, [demoEnabled, prefs]);

  // Scan workspace whenever root or enabled kinds change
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
        setErrorMessage(t("无法打开文件：{reason}", { reason: String(reason) }));
      }
    },
    [kinds, root, t],
  );

  useEffect(() => {
    void rescan();
  }, [rescan]);

  // Sync window title
  useEffect(() => {
    const parts: string[] = [];
    if (current?.name) parts.push(isDirty ? `• ${current.name}` : current.name);
    if (root) parts.push(baseName(root));
    parts.push("BetterMD");
    void setDesktopWindowTitle(parts.join(" — "));
  }, [current?.name, isDirty, root]);

  // Track Tauri window maximize state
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

  // Intercept native window close if dirty
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let unlisten: (() => void) | undefined;
    void currentDesktopWindow()
      .onCloseRequested((event) => {
        if (allowNativeClose.current || !dirtyRef.current) return;
        event.preventDefault();
        setPendingAction({ type: "close-window" });
      })
      .then((stop) => {
        unlisten = stop;
      });
    return () => unlisten?.();
  }, []);

  // Close MainMenu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest(".menu-popover, .titlebar-brand")) {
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

  // Load a document directly (caller handles dirty guard)
  const loadDocument = useCallback(
    async (node: FileNode, recordHistory = true) => {
      try {
        const raw = await readTextFile(node.path);
        const normalized = node.extension === "json" ? prettyJsonOrRaw(raw) : raw;
        setCurrent(node);
        setContent(normalized);
        setSavedContent(normalized);
        setSaveState("idle");
        setToolFeedback(undefined);
        setCsvSearchCell(undefined);

        if (node.extension === "md") {
          setViewMode(prefs.textTypes.markdownView);
        } else if (node.extension === "csv") {
          setCsvViewMode("table");
          setCsvHasHeader(true);
        }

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

  // Switch workspace in-place (caller handles dirty guard)
  const enterWorkspace = useCallback(
    (folder: string, fileToOpen?: string) => {
      prefs.recordRecentFolder(folder);
      setRoot(folder);
      setCurrent(undefined);
      setContent("");
      setSavedContent("");
      setSaveState("idle");
      setFileHistory([]);
      setFileHistoryIndex(-1);
      setExpanded(fileToOpen ? expandedPathsForFile(fileToOpen) : new Set());
      setStartupFilePath(fileToOpen);
      setSearchScope(null);
      setContextMenu(undefined);
      setToolFeedback(undefined);
    },
    [prefs],
  );

  // Handle OS file association on first launch
  useEffect(() => {
    if (root || didCheckStartup.current || !isDesktopRuntime()) return;
    didCheckStartup.current = true;
    void getStartupFile().then((file) => {
      if (file) {
        enterWorkspace(file.workspace, file.path);
      }
    });
  }, [enterWorkspace, root]);

  // Open pending startup file once workspace root is ready
  useEffect(() => {
    if (!root || !startupFilePath) return;
    const ext = supportedFileKind(startupFilePath);
    const targetPath = startupFilePath;
    setStartupFilePath(undefined);
    if (!ext) return;
    setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(targetPath)]));
    void loadDocument(
      {
        name: baseName(targetPath),
        path: targetPath,
        is_dir: false,
        extension: ext,
      },
      true,
    );
  }, [loadDocument, root, startupFilePath]);

  // Guarded transitions
  const requestOpenFile = useCallback(
    (node: FileNode, recordHistory = true, nextHistoryIndex?: number) => {
      if (isDirty && node.path !== current?.path) {
        setPendingAction({
          type: "open-file",
          node,
          recordHistory,
          historyIndex: nextHistoryIndex,
        });
        return;
      }
      if (nextHistoryIndex !== undefined) {
        setFileHistoryIndex(nextHistoryIndex);
      }
      void loadDocument(node, recordHistory);
    },
    [current?.path, isDirty, loadDocument],
  );

  const requestSwitchWorkspace = useCallback(
    (folder: string, fileToOpen?: string) => {
      if (isDirty) {
        setPendingAction({ type: "switch-workspace", folder, fileToOpen });
        return;
      }
      enterWorkspace(folder, fileToOpen);
    },
    [enterWorkspace, isDirty],
  );

  const openWorkspaceInNewWindow = useCallback(
    (folder: string, fileToOpen?: string) => {
      prefs.recordRecentFolder(folder);
      if (!isDesktopRuntime()) {
        if (demoEnabled) {
          requestSwitchWorkspace(folder, fileToOpen);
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
          `${baseName(folder)} — BetterMD`,
        );
        win.once("tauri://error", (event) => {
          setErrorMessage(t("无法创建新窗口：{reason}", { reason: String(event.payload) }));
        });
      } catch (reason) {
        setErrorMessage(t("无法创建新窗口：{reason}", { reason: String(reason) }));
      }
    },
    [demoEnabled, prefs, requestSwitchWorkspace, t],
  );

  const chooseFolder = useCallback(
    async (inNewWindow = false) => {
      if (!isDesktopRuntime()) {
        if (demoEnabled) {
          requestSwitchWorkspace(DEMO_WORKSPACE_ROOT, `${DEMO_WORKSPACE_ROOT}\\README.md`);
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
          if (inNewWindow) openWorkspaceInNewWindow(picked);
          else requestSwitchWorkspace(picked);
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
    void currentDesktopWindow().close();
  }, []);

  const requestCloseWindow = useCallback(() => {
    if (isDirty) {
      setPendingAction({ type: "close-window" });
      return;
    }
    finishCloseWindow();
  }, [finishCloseWindow, isDirty]);

  const requestReturnWelcome = useCallback(() => {
    if (isDirty) {
      setPendingAction({ type: "return-welcome" });
      return;
    }
    setRoot(undefined);
    setTree([]);
    setCurrent(undefined);
    setContent("");
    setSavedContent("");
    setFileHistory([]);
    setFileHistoryIndex(-1);
    setSearchScope(null);
  }, [isDirty]);

  const saveCurrent = useCallback(async (): Promise<boolean> => {
    if (!current || !root || !isDirty) return !isDirty;
    if (saveState === "saving") return false;
    setSaveState("saving");
    try {
      await writeWorkspaceTextFile(root, current.path, content);
      setSavedContent(content);
      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 1600);
      return true;
    } catch (reason) {
      setSaveState("idle");
      setErrorMessage(t("保存失败：{reason}", { reason: String(reason) }));
      return false;
    }
  }, [content, current, isDirty, root, saveState, t]);

  const executePendingAction = useCallback(() => {
    const action = pendingAction;
    setPendingAction(undefined);
    if (!action) return;
    if (action.type === "open-file") {
      if (action.historyIndex !== undefined) setFileHistoryIndex(action.historyIndex);
      void loadDocument(action.node, action.recordHistory);
    } else if (action.type === "switch-workspace") {
      enterWorkspace(action.folder, action.fileToOpen);
    } else if (action.type === "return-welcome") {
      setRoot(undefined);
      setTree([]);
      setCurrent(undefined);
      setContent("");
      setSavedContent("");
      setFileHistory([]);
      setFileHistoryIndex(-1);
      setSearchScope(null);
    } else if (action.type === "close-window") {
      finishCloseWindow();
    }
  }, [enterWorkspace, finishCloseWindow, loadDocument, pendingAction]);

  const saveAndExecutePending = useCallback(async () => {
    if (await saveCurrent()) {
      executePendingAction();
    }
  }, [executePendingAction, saveCurrent]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return;
      const key = normaliseShortcut(event);

      if (current && key === "Ctrl+S") {
        event.preventDefault();
        void saveCurrent();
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
  }, [current, prefs.shortcuts.find, prefs.shortcuts.projectFind, root, saveCurrent, settingsOpen]);

  // CSV derived state
  const isCsv = current?.extension === "csv";
  const csvTable = useMemo<CsvTable | undefined>(
    () => (isCsv ? parseCsvTable(content, csvHasHeader, prefs.locale) : undefined),
    [content, csvHasHeader, isCsv, prefs.locale],
  );

  const writeCsv = useCallback(
    (table: CsvTable, rows = table.rows, header = csvHasHeader) => {
      setContent(serializeCsv(table, rows, header));
    },
    [csvHasHeader],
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

  // JSON toolbar actions
  const handleJsonAction = (action: JsonTransform) => {
    try {
      const next = transformJson(content, action);
      if (action === "validate") {
        showToolFeedback(t("JSON 格式有效"));
        return;
      }
      setContent(next);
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

  // Workspace entry CRUD
  const handleSubmitEntry = async (name: string, kind: EntryKind) => {
    if (!root || !entryModal) return;
    try {
      if (entryModal.mode === "create") {
        const targetPath = joinEntryPath(entryModal.parentPath, name, kind);
        await createWorkspaceEntry(root, targetPath, kind === "folder");
        setEntryModal(undefined);
        await rescan();
        setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(targetPath), entryModal.parentPath]));
        if (kind !== "folder" && !isDirty) {
          void loadDocument({
            name: baseName(targetPath),
            path: targetPath,
            is_dir: false,
            extension: kind,
          });
        }
      } else {
        if (entryModal.node.path === current?.path && isDirty) {
          setErrorMessage(t("请先保存或放弃当前文件的更改，再重命名。"));
          return;
        }
        const nextPath = await renameWorkspaceEntry(root, entryModal.node.path, name);
        const nextExt = entryModal.node.is_dir ? undefined : supportedFileKind(nextPath);
        if (entryModal.node.path === current?.path) {
          setCurrent({
            ...entryModal.node,
            path: nextPath,
            name: baseName(nextPath),
            extension: nextExt,
          });
        }
        setFileHistory((items) =>
          items.map((item) =>
            item.path === entryModal.node.path
              ? { ...item, path: nextPath, name: baseName(nextPath), extension: nextExt }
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
    if (deleteTarget.path === current?.path && isDirty) {
      setErrorMessage(t("请先保存或放弃当前文件的更改，再删除。"));
      return;
    }
    try {
      await deleteWorkspaceEntry(root, deleteTarget.path);
      if (deleteTarget.path === current?.path) {
        setCurrent(undefined);
        setContent("");
        setSavedContent("");
      }
      setFileHistory((items) => items.filter((item) => item.path !== deleteTarget.path));
      setDeleteTarget(undefined);
      await rescan();
    } catch (reason) {
      setErrorMessage(t("文件操作失败：{reason}", { reason: String(reason) }));
    }
  };

  // Search execution (debounced + immediate)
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
      requestOpenFile(target);
    }
  };

  // Focus editor selection / CSV cell after jumping from Search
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
      if (current?.extension === "md" && viewMode === "preview") {
        setViewMode("split");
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
    pendingSearchFocus,
    showToolFeedback,
    t,
    viewMode,
  ]);

  // Sidebar resize drag handler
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

  // Markdown workspace link navigation
  const handleOpenMarkdownLink = (href: string) => {
    if (!current) return;
    const targetPath = resolveWorkspaceLink(current.path, href);
    const ext = supportedFileKind(targetPath);
    if (!ext) return;
    setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(targetPath)]));
    requestOpenFile({
      name: baseName(targetPath),
      path: targetPath,
      is_dir: false,
      extension: ext,
    });
  };

  const shellStyle = {
    "--editor-font": prefs.appearance.fontFamily,
    "--editor-font-size": `${prefs.appearance.fontSize}px`,
    "--editor-line-height": String(prefs.appearance.lineHeight),
  } as CSSProperties;

  return (
    <div className="app-shell" data-theme={prefs.resolvedTheme} style={shellStyle}>
      <TitleBar
        workspaceName={root ? baseName(root) : undefined}
        activeFileName={current?.name}
        isDirty={isDirty}
        isWelcome={!root}
        maximized={maximized}
        menuOpen={menuOpen}
        sidebarVisible={sidebarVisible}
        themePreference={prefs.appearance.theme}
        findShortcut={prefs.shortcuts.find}
        onToggleMenu={() => setMenuOpen((open) => !open)}
        onToggleSidebar={() => setSidebarVisible((v) => !v)}
        onOpenSearch={() => {
          setSearchScope(current ? "file" : "project");
          setSearchQuery("");
          setSearchMatches([]);
        }}
        onCycleTheme={prefs.cycleTheme}
        onOpenSettings={() => {
          setMenuOpen(false);
          setSettingsOpen(true);
        }}
        onCloseWindow={requestCloseWindow}
        t={t}
      />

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
            requestSwitchWorkspace(folder);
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

      <div className="app-body">
        {!root ? (
          <WelcomeView
            recentFolders={prefs.recentFolders}
            themePreference={prefs.appearance.theme}
            onChooseFolder={() => void chooseFolder(false)}
            onOpenRecent={(folder) => requestSwitchWorkspace(folder)}
            onOpenRecentNewWindow={(folder) => openWorkspaceInNewWindow(folder)}
            onRemoveRecent={prefs.removeRecentFolder}
            onClearRecent={prefs.clearRecentFolders}
            onSelectTheme={prefs.setTheme}
            onOpenSettings={() => setSettingsOpen(true)}
            t={t}
          />
        ) : (
          <div className="workspace-layout">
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
                  onHistory={(direction) => {
                    const nextIdx = fileHistoryIndex + direction;
                    const target = fileHistory[nextIdx];
                    if (target) requestOpenFile(target, false, nextIdx);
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
                      setExpanded((prev) => new Set([...prev, ...expandedPathsForFile(current.path)]));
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
                  onOpenFile={(node) => requestOpenFile(node)}
                  onOpenContextMenu={(node, x, y) => setContextMenu({ node, x, y })}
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

            <main className="editor-column">
              <EditorHeader
                workspaceRoot={root}
                currentPath={current?.path}
                fileKind={current?.extension}
                viewMode={viewMode}
                csvViewMode={csvViewMode}
                csvHasHeader={csvHasHeader}
                toolFeedback={toolFeedback}
                isDirty={isDirty}
                saveState={saveState}
                onSave={() => void saveCurrent()}
                onMarkdownMode={setViewMode}
                onJsonAction={handleJsonAction}
                onCsvViewMode={setCsvViewMode}
                onFormatCsv={handleFormatCsv}
                onToggleCsvHeader={() => setCsvHasHeader((v) => !v)}
                onAddCsvRow={handleAddCsvRow}
                onDeleteCsvRows={handleDeleteCsvRows}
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
              ) : current.extension === "md" ? (
                <MarkdownEditor
                  value={content}
                  viewMode={viewMode}
                  onChange={setContent}
                  onOpenLink={handleOpenMarkdownLink}
                  textareaRef={textareaRef}
                  t={t}
                />
              ) : current.extension === "json" ? (
                <JsonEditor
                  value={content}
                  resolvedTheme={prefs.resolvedTheme}
                  onChange={(value) => {
                    setContent(value);
                    setToolFeedback(undefined);
                  }}
                  editorRef={jsonEditorRef}
                />
              ) : current.extension === "csv" && csvViewMode === "table" && csvTable ? (
                <CsvEditor
                  table={csvTable}
                  resolvedTheme={prefs.resolvedTheme}
                  fontFamily={prefs.appearance.fontFamily}
                  fontSize={prefs.appearance.fontSize}
                  searchHighlightCell={csvSearchCell}
                  gridRef={csvGridRef}
                  onRowsChange={(rows) => {
                    writeCsv(csvTable, rows);
                    setToolFeedback(undefined);
                  }}
                />
              ) : (
                <PlainTextEditor
                  value={content}
                  onChange={setContent}
                  textareaRef={textareaRef}
                  t={t}
                />
              )}
            </main>
          </div>
        )}
      </div>

      {root && (
        <StatusBar
          fileKind={current?.extension}
          content={content}
          csvTable={csvTable}
          isDirty={isDirty}
          saveState={saveState}
          themePreference={prefs.appearance.theme}
          locale={prefs.locale}
          onCycleTheme={prefs.cycleTheme}
          onToggleLocale={() =>
            prefs.setLocale(prefs.locale === "zh-CN" ? "en-US" : "zh-CN")
          }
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

      {settingsOpen && (
        <SettingsModal
          locale={prefs.locale}
          appearance={prefs.appearance}
          markdownView={prefs.textTypes.markdownView}
          shortcuts={prefs.shortcuts}
          recentCount={prefs.recentFolders.length}
          updateStatus={updater.status}
          updateVersion={updater.version}
          onChangeLocale={prefs.setLocale}
          onChangeTheme={prefs.setTheme}
          onChangeFontFamily={prefs.setFontFamily}
          onChangeFontSize={prefs.setFontSize}
          onChangeLineHeight={prefs.setLineHeight}
          onChangeMarkdownView={(mode) =>
            prefs.setTextTypes({ markdownView: mode })
          }
          onChangeShortcut={(key, value) =>
            prefs.setShortcuts((prev) => ({ ...prev, [key]: value }))
          }
          onClearRecent={prefs.clearRecentFolders}
          onCheckUpdates={() => void updater.checkForUpdates()}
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
          message={t("当前文档有尚未保存的更改，是否先保存？")}
          confirmLabel={
            saveState === "saving"
              ? t("保存中…")
              : pendingAction.type === "close-window"
                ? t("保存并关闭")
                : t("保存并继续")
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
