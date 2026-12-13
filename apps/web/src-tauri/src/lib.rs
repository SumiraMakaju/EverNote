mod backup;
mod db;

use keyring::Entry as Secret;
use rusqlite::Connection;
use std::{path::Path, sync::Mutex};
use tauri::{Manager, State};

struct Db(Mutex<Connection>);
type Reply<T> = Result<T, String>;

fn text<E: ToString>(e: E) -> String { e.to_string() }

// The key lives in the operating system's credential store, never in a file.
fn load_key(db_path: &Path) -> Reply<String> {
    let secret = Secret::new("evernote", "database-key").map_err(text)?;
    match secret.get_password() {
        Ok(key) => Ok(key),
        Err(keyring::Error::NoEntry) if !db_path.exists() => {
            let mut bytes = [0u8; 32];
            getrandom::getrandom(&mut bytes).map_err(text)?;
            let key: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
            secret.set_password(&key).map_err(text)?;
            Ok(key)
        }
        Err(e) => Err(format!("Cannot read the database key: {e}")),
    }
}

#[tauri::command]
fn get_entry(state: State<Db>, id: String) -> Reply<Option<db::Entry>> {
    db::get(&*state.0.lock().map_err(text)?, &id).map_err(text)
}

#[tauri::command]
fn list_entries(state: State<Db>) -> Reply<Vec<db::Entry>> {
    db::list(&*state.0.lock().map_err(text)?).map_err(text)
}

#[tauri::command]
fn put_entry(state: State<Db>, entry: db::Entry) -> Reply<()> {
    db::put(&mut *state.0.lock().map_err(text)?, &entry).map_err(text)
}

#[tauri::command]
fn export_backup(app: tauri::AppHandle, state: State<Db>, password: String) -> Reply<String> {
    let entries = db::list(&*state.0.lock().map_err(text)?).map_err(text)?;
    let file = backup::seal(&entries, &password)?;
    let stamp = std::time::UNIX_EPOCH.elapsed().map_err(text)?.as_secs();
    let path = app.path().document_dir().map_err(text)?.join(format!("evernote-backup-{stamp}.json"));
    std::fs::write(&path, file).map_err(text)?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn restore_backup(state: State<Db>, file: String, password: String) -> Reply<usize> {
    let entries = backup::unseal(&file, &password)?;
    backup::merge(&mut *state.0.lock().map_err(text)?, &entries)
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let path = dir.join("journal.db");
            let key = load_key(&path)?;
            app.manage(Db(Mutex::new(db::open(&path, &key)?)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_entry, list_entries, put_entry, export_backup, restore_backup])
        .run(tauri::generate_context!())
        .expect("error while running EverNote");
}
