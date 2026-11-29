# BetterMD Architecture

BetterMD is a local desktop document reader and editor built with **Tauri v2**, **React 18**, and **TypeScript**, supporting Markdown (`.md`), JSON (`.json`), CSV (`.csv`), and plain text (`.txt`).

## Structure

- `src/types/`: shared domain data models (`FileNode`, `AppearanceSettings`, `CsvTable`, `SearchMatch`, etc.).
- `src/lib/`: pure, side-effect-free logic and platform adapters:
  - `paths.ts`, `csv.ts`, `json.ts`, `search.ts`, `shortcuts.ts`, `preferences.ts`, `i18n.ts`
  - `desktop.ts`: typed boundary for Tauri commands, dialogs, windows, and updater APIs.
- `src/hooks/`: cohesive React state hooks (`usePreferences`, `useUpdater`).
- `src/components/`: feature-grouped UI components:
  - `chrome/`: `WindowControls`, `MainMenu`, `StatusBar`
  - `welcome/`: `WelcomeView`
  - `workspace/`: `Sidebar`, `FileTree`, `TabBar`, `ContextMenu`, `EditorHeader`
  - `editors/`: `MarkdownEditor` (split sync scroll, outline TOC, code cards), `JsonEditor` (lazy CodeMirror), `JsonTreeView`, `CsvEditor` (lazy AG Grid + quick filter), `PlainTextEditor`, `EmptyEditorState`
  - `overlays/`: `Modal`, `SettingsModal`, `SearchModal`, `EntryModal`, `ConfirmDialog`, `ErrorDialog`
- `src/styles/`: modular CSS design system powered by semantic custom properties (`tokens.css` defines Pure White `light`, Warm Paper `paper`, and Deep Dark `dark` themes).
- `src-tauri/src/`: Rust file-system commands with workspace boundary checks, atomic writes, ignored-directory filtering, and unit tests.

## Verification

- Frontend unit & component tests: `npm test`
- Production typecheck & bundle: `npm run build`
- Rust backend tests: `cargo test --manifest-path src-tauri/Cargo.toml`
