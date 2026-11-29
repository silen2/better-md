#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod workspace;

use workspace::{
    create_workspace_entry, delete_workspace_entry, read_text_file, rename_workspace_entry,
    resolve_drop_target, scan_workspace, search_workspace, startup_file, write_text_file,
};

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            scan_workspace,
            read_text_file,
            write_text_file,
            create_workspace_entry,
            rename_workspace_entry,
            delete_workspace_entry,
            search_workspace,
            startup_file,
            resolve_drop_target
        ])
        .run(tauri::generate_context!())
        .expect("error while running BetterMD")
}
