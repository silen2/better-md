use serde::Serialize;
use std::{
    env,
    fs::{self, File},
    io::Write,
    path::{Component, Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct FileNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub extension: Option<String>,
    pub children: Option<Vec<FileNode>>,
}
#[derive(Serialize)]
pub struct StartupFile {
    pub path: String,
    pub workspace: String,
}
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct DropTarget {
    pub workspace: String,
    pub file: Option<String>,
}
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct SearchResult {
    pub path: String,
    pub line: usize,
    pub text: String,
}

pub fn supported(path: &Path, extensions: &[String]) -> Option<String> {
    let kind = match path.extension()?.to_string_lossy().to_lowercase().as_str() {
        "md" => "md",
        "json" => "json",
        "txt" => "text",
        "csv" => "csv",
        _ => return None,
    };
    extensions
        .iter()
        .any(|item| item == kind)
        .then(|| kind.to_string())
}
const IGNORED_DIRS: &[&str] = &[
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    ".next",
    ".nuxt",
    ".venv",
    "__pycache__",
    "node_modules",
    "target",
    "dist",
    "build",
];
const MAX_SEARCH_FILE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_SEARCH_RESULTS: usize = 500;

fn is_ignored_dir(name: &str) -> bool {
    IGNORED_DIRS
        .iter()
        .any(|ignored| ignored.eq_ignore_ascii_case(name))
}

pub fn scan(path: &Path, extensions: &[String]) -> Vec<FileNode> {
    let mut nodes = fs::read_dir(path)
        .ok()
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let entry = entry.ok()?;
            let item = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            if item.is_dir() {
                if is_ignored_dir(&name) {
                    return None;
                }
                Some(FileNode {
                    name,
                    path: item.to_string_lossy().into_owned(),
                    is_dir: true,
                    extension: None,
                    children: Some(scan(&item, extensions)),
                })
            } else {
                supported(&item, extensions).map(|extension| FileNode {
                    name,
                    path: item.to_string_lossy().into_owned(),
                    is_dir: false,
                    extension: Some(extension),
                    children: None,
                })
            }
        })
        .collect::<Vec<_>>();
    nodes.sort_by_key(|node| (!node.is_dir, node.name.to_lowercase()));
    nodes
}
pub fn scan_root(path: &Path, extensions: &[String]) -> Result<Vec<FileNode>, String> {
    if !path.exists() {
        return Err("Workspace folder does not exist or has been deleted.".into());
    }
    if !path.is_dir() {
        return Err("Workspace path is not a folder.".into());
    }
    fs::read_dir(path).map_err(|error| error.to_string())?;
    Ok(scan(path, extensions))
}

#[tauri::command]
pub fn scan_workspace(root: String, extensions: Vec<String>) -> Result<Vec<FileNode>, String> {
    scan_root(Path::new(&root), &extensions)
}

pub fn filter_existing_dirs(paths: &[String]) -> Vec<String> {
    paths
        .iter()
        .filter(|path| Path::new(path).is_dir())
        .cloned()
        .collect()
}

#[tauri::command]
pub async fn filter_existing_directories(paths: Vec<String>) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || filter_existing_dirs(&paths))
        .await
        .unwrap_or_default()
}
#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(path).map_err(|error| error.to_string())
}
pub fn write_text_file_in_workspace(root: &Path, path: &Path, content: &str) -> Result<(), String> {
    let root = root.canonicalize().map_err(|error| error.to_string())?;
    let path = path.canonicalize().map_err(|error| error.to_string())?;
    if !path.is_file()
        || supported(
            &path,
            &["md".into(), "json".into(), "text".into(), "csv".into()],
        )
        .is_none()
    {
        return Err("Only existing Markdown, JSON, text, or CSV files can be saved.".into());
    }
    if !path.starts_with(&root) {
        return Err("The file must belong to the current workspace.".into());
    }
    let parent = path.parent().ok_or("The file has no parent directory.")?;
    let suffix = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_nanos();
    let temporary = parent.join(format!(".folio-{suffix}.tmp"));
    let result = (|| -> Result<(), String> {
        let mut file = File::create(&temporary).map_err(|error| error.to_string())?;
        file.write_all(content.as_bytes())
            .map_err(|error| error.to_string())?;
        file.sync_all().map_err(|error| error.to_string())?;
        fs::rename(&temporary, &path).map_err(|error| error.to_string())?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}
#[tauri::command]
pub fn write_text_file(root: String, path: String, content: String) -> Result<(), String> {
    write_text_file_in_workspace(Path::new(&root), Path::new(&path), &content)
}
fn allowed_extensions() -> Vec<String> {
    vec!["md".into(), "json".into(), "text".into(), "csv".into()]
}
fn resolve_workspace_path(root: &Path, path: &Path) -> Result<(PathBuf, PathBuf), String> {
    let root = root.canonicalize().map_err(|error| error.to_string())?;
    let path = if path.exists() {
        path.canonicalize().map_err(|error| error.to_string())?
    } else {
        let parent = path
            .parent()
            .ok_or("The target path has no parent directory.")?
            .canonicalize()
            .map_err(|error| error.to_string())?;
        let name = path
            .file_name()
            .ok_or("The target path has no file name.")?;
        parent.join(name)
    };
    if path == root || !path.starts_with(&root) {
        return Err("The path must belong to the current workspace.".into());
    }
    Ok((root, path))
}
fn valid_entry_name(name: &str) -> bool {
    let path = Path::new(name);
    !name.trim().is_empty()
        && path.components().count() == 1
        && matches!(path.components().next(), Some(Component::Normal(_)))
}
pub fn create_workspace_entry_in_workspace(
    root: &Path,
    path: &Path,
    is_dir: bool,
) -> Result<(), String> {
    let (_, path) = resolve_workspace_path(root, path)?;
    if path.exists() {
        return Err("A file or folder with this name already exists.".into());
    }
    if is_dir {
        fs::create_dir(&path).map_err(|error| error.to_string())
    } else if supported(&path, &allowed_extensions()).is_none() {
        Err("New files must use .md, .json, .txt, or .csv.".into())
    } else {
        File::create(&path)
            .and_then(|file| file.sync_all())
            .map_err(|error| error.to_string())
    }
}
#[tauri::command]
pub fn create_workspace_entry(root: String, path: String, is_dir: bool) -> Result<(), String> {
    create_workspace_entry_in_workspace(Path::new(&root), Path::new(&path), is_dir)
}
pub fn rename_workspace_entry_in_workspace(
    root: &Path,
    path: &Path,
    new_name: &str,
) -> Result<PathBuf, String> {
    if !valid_entry_name(new_name) {
        return Err("The new name must not contain a path.".into());
    }
    let (_, path) = resolve_workspace_path(root, path)?;
    let target = path
        .parent()
        .ok_or("The target path has no parent directory.")?
        .join(new_name);
    if target.exists() {
        return Err("A file or folder with this name already exists.".into());
    }
    if path.is_file() && supported(&target, &allowed_extensions()).is_none() {
        return Err("Files must use .md, .json, .txt, or .csv.".into());
    }
    fs::rename(&path, &target).map_err(|error| error.to_string())?;
    Ok(target)
}
#[tauri::command]
pub fn rename_workspace_entry(
    root: String,
    path: String,
    new_name: String,
) -> Result<String, String> {
    rename_workspace_entry_in_workspace(Path::new(&root), Path::new(&path), &new_name)
        .map(|path| path.to_string_lossy().into_owned())
}
pub fn delete_workspace_entry_in_workspace(root: &Path, path: &Path) -> Result<(), String> {
    let (_, path) = resolve_workspace_path(root, path)?;
    if path.is_dir() {
        fs::remove_dir_all(path).map_err(|error| error.to_string())
    } else {
        fs::remove_file(path).map_err(|error| error.to_string())
    }
}
#[tauri::command]
pub fn delete_workspace_entry(root: String, path: String) -> Result<(), String> {
    delete_workspace_entry_in_workspace(Path::new(&root), Path::new(&path))
}
#[tauri::command]
pub fn startup_file() -> Option<StartupFile> {
    let supported_types = vec![
        "md".to_string(),
        "json".to_string(),
        "text".to_string(),
        "csv".to_string(),
    ];
    env::args_os().skip(1).find_map(|argument| {
        let path = PathBuf::from(argument);
        if !path.is_file() || supported(&path, &supported_types).is_none() {
            return None;
        }
        let path = path.canonicalize().ok()?;
        Some(StartupFile {
            path: path.to_string_lossy().into_owned(),
            workspace: path.parent()?.to_string_lossy().into_owned(),
        })
    })
}
pub fn collect_files(
    path: &Path,
    extensions: &[String],
    query: &str,
    results: &mut Vec<SearchResult>,
) {
    if results.len() >= MAX_SEARCH_RESULTS {
        return;
    }
    let Ok(entries) = fs::read_dir(path) else {
        return;
    };
    let normalized_query = query.to_lowercase();
    if normalized_query.is_empty() {
        return;
    }
    for entry in entries.flatten() {
        if results.len() >= MAX_SEARCH_RESULTS {
            break;
        }
        let item = entry.path();
        if item.is_dir() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !is_ignored_dir(&name) {
                collect_files(&item, extensions, query, results);
            }
        } else if supported(&item, extensions).is_some() {
            let within_limit = item
                .metadata()
                .map(|meta| meta.len() <= MAX_SEARCH_FILE_BYTES)
                .unwrap_or(false);
            if !within_limit {
                continue;
            }
            if let Ok(text) = fs::read_to_string(&item) {
                for (index, line) in text.lines().enumerate() {
                    if line.to_lowercase().contains(&normalized_query) {
                        results.push(SearchResult {
                            path: item.to_string_lossy().into_owned(),
                            line: index + 1,
                            text: line.to_string(),
                        });
                        if results.len() >= MAX_SEARCH_RESULTS {
                            break;
                        }
                    }
                }
            }
        }
    }
}
#[tauri::command]
pub fn search_workspace(root: String, extensions: Vec<String>, query: String) -> Vec<SearchResult> {
    let mut results = Vec::new();
    collect_files(&PathBuf::from(root), &extensions, &query, &mut results);
    results
}

pub fn resolve_drop_path(raw: &Path) -> Result<DropTarget, String> {
    if !raw.exists() {
        return Err("The dropped path does not exist.".into());
    }
    let canonical = raw.canonicalize().map_err(|error| error.to_string())?;
    if canonical.is_dir() {
        return Ok(DropTarget {
            workspace: canonical.to_string_lossy().into_owned(),
            file: None,
        });
    }
    if canonical.is_file() && supported(&canonical, &allowed_extensions()).is_some() {
        let parent = canonical
            .parent()
            .ok_or("The dropped file has no parent directory.")?;
        return Ok(DropTarget {
            workspace: parent.to_string_lossy().into_owned(),
            file: Some(canonical.to_string_lossy().into_owned()),
        });
    }
    Err("Only folders or Markdown (.md), JSON (.json), text (.txt), and CSV (.csv) files can be opened.".into())
}

#[tauri::command]
pub fn resolve_drop_target(path: String) -> Result<DropTarget, String> {
    resolve_drop_path(Path::new(&path))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};
    fn fixture() -> PathBuf {
        let suffix = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time")
            .as_nanos();
        let root = env::temp_dir().join(format!("bettermd-{suffix}"));
        fs::create_dir_all(root.join("docs")).expect("dir");
        fs::write(root.join("README.md"), "BetterMD\nwelcome").expect("md");
        fs::write(root.join("docs/config.json"), "{\"name\":\"bettermd\"}").expect("json");
        fs::write(root.join("image.png"), "ignored").expect("image");
        root
    }
    #[test]
    fn filters_supported_types() {
        let kinds = vec!["md".into(), "json".into()];
        assert_eq!(supported(Path::new("README.MD"), &kinds), Some("md".into()));
        assert_eq!(supported(Path::new("notes.txt"), &kinds), None);
    }
    #[test]
    fn scans_nested_workspace() {
        let root = fixture();
        let nodes = scan(&root, &["md".into(), "json".into()]);
        assert_eq!(nodes.len(), 2);
        assert!(nodes[0].is_dir);
        assert_eq!(
            nodes[0].children.as_ref().expect("children")[0].name,
            "config.json"
        );
        assert_eq!(nodes[1].name, "README.md");
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn searches_case_insensitively() {
        let root = fixture();
        let mut results = Vec::new();
        collect_files(
            &root,
            &["md".into(), "json".into()],
            "BETTERMD",
            &mut results,
        );
        assert_eq!(results.len(), 2);
        assert!(results.iter().all(|result| result.line == 1));
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn writes_supported_file_inside_workspace() {
        let root = fixture();
        let file = root.join("README.md");
        write_text_file_in_workspace(&root, &file, "saved content").expect("write");
        assert_eq!(fs::read_to_string(&file).expect("read"), "saved content");
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn refuses_to_write_outside_workspace() {
        let root = fixture();
        let outside = env::temp_dir().join("bettermd-outside.md");
        fs::write(&outside, "keep me").expect("outside fixture");
        let error = write_text_file_in_workspace(&root, &outside, "overwrite")
            .expect_err("outside write must fail");
        assert!(error.contains("current workspace"));
        assert_eq!(fs::read_to_string(&outside).expect("read"), "keep me");
        fs::remove_file(outside).expect("cleanup outside");
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn creates_and_renames_supported_entries_inside_workspace() {
        let root = fixture();
        let new_file = root.join("note.md");
        create_workspace_entry_in_workspace(&root, &new_file, false).expect("create file");
        let renamed = rename_workspace_entry_in_workspace(&root, &new_file, "renamed.md")
            .expect("rename file");
        assert!(renamed.exists());
        assert!(create_workspace_entry_in_workspace(&root, &root.join("folder"), true).is_ok());
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn rejects_unsafe_entry_paths_and_deletes_workspace_files() {
        let root = fixture();
        let invalid = create_workspace_entry_in_workspace(&root, &root.join("bad.exe"), false)
            .expect_err("unsupported type must fail");
        assert!(invalid.contains(".md"));
        let source = root.join("README.md");
        assert!(rename_workspace_entry_in_workspace(&root, &source, "../outside.md").is_err());
        delete_workspace_entry_in_workspace(&root, &source).expect("delete file");
        assert!(!source.exists());
        assert!(delete_workspace_entry_in_workspace(&root, &root).is_err());
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn skips_ignored_directories_when_scanning_and_searching() {
        let root = fixture();
        fs::create_dir_all(root.join(".git")).expect("git dir");
        fs::create_dir_all(root.join("node_modules/pkg")).expect("nm dir");
        fs::write(root.join(".git/notes.md"), "BETTERMD hidden").expect("git md");
        fs::write(root.join("node_modules/pkg/README.md"), "BETTERMD dep").expect("nm md");

        let nodes = scan(&root, &["md".into(), "json".into()]);
        assert!(nodes.iter().all(|node| node.name != ".git" && node.name != "node_modules"));

        let mut results = Vec::new();
        collect_files(&root, &["md".into(), "json".into()], "BETTERMD", &mut results);
        assert_eq!(results.len(), 2);
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn resolves_dropped_folders_and_supported_files() {
        let root = fixture();
        let canonical_root = root.canonicalize().expect("canon root");
        let dir_target = resolve_drop_path(&root).expect("drop folder");
        assert_eq!(dir_target.workspace, canonical_root.to_string_lossy());
        assert_eq!(dir_target.file, None);

        let md_path = root.join("README.md");
        let file_target = resolve_drop_path(&md_path).expect("drop md");
        assert_eq!(file_target.workspace, canonical_root.to_string_lossy());
        assert_eq!(
            file_target.file,
            Some(md_path.canonicalize().expect("canon md").to_string_lossy().into_owned())
        );

        assert!(resolve_drop_path(&root.join("image.png")).is_err());
        fs::remove_dir_all(root).expect("cleanup");
    }
    #[test]
    fn validates_workspace_root_and_filters_existing_directories() {
        let root = fixture();
        let docs = root.join("docs");
        let missing = root.join("deleted-project");
        let file = root.join("README.md");

        assert!(scan_root(&root, &["md".into(), "json".into()]).is_ok());
        assert!(scan_root(&missing, &["md".into()]).is_err());
        assert!(scan_root(&file, &["md".into()]).is_err());

        let input = vec![
            root.to_string_lossy().into_owned(),
            missing.to_string_lossy().into_owned(),
            file.to_string_lossy().into_owned(),
            docs.to_string_lossy().into_owned(),
        ];
        let existing = filter_existing_dirs(&input);
        assert_eq!(
            existing,
            vec![
                root.to_string_lossy().into_owned(),
                docs.to_string_lossy().into_owned(),
            ]
        );
        fs::remove_dir_all(root).expect("cleanup");
    }
}
