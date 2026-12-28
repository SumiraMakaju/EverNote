mod backup;
mod db;
mod lock;
mod scrapbook;

use keyring::Entry as Secret;
use rusqlite::Connection;
use serde::Serialize;
use std::{path::{Path, PathBuf}, sync::Mutex};
use tauri::{Manager, State};

struct Db(Mutex<Connection>);
struct LockState {
    lock: Mutex<lock::Lock>,
    file: PathBuf,
}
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

// Every command that touches diary data calls this first, so the lock is enforced here
// in Rust and not only by the screen.
fn guard(state: &State<LockState>) -> Reply<()> {
    if state.lock.lock().map_err(text)?.unlocked() {
        Ok(())
    } else {
        Err("EverNote is locked.".into())
    }
}

fn save_lock(file: &Path, phc: &str) -> Reply<()> {
    std::fs::write(file, serde_json::json!({ "phc": phc }).to_string()).map_err(text)
}

#[derive(Serialize)]
struct LockInfo {
    configured: bool,
    unlocked: bool,
}

#[tauri::command]
fn lock_status(state: State<LockState>) -> Reply<LockInfo> {
    let lock = state.lock.lock().map_err(text)?;
    Ok(LockInfo { configured: lock.configured(), unlocked: lock.unlocked() })
}

#[tauri::command]
fn set_password(state: State<LockState>, password: String) -> Reply<()> {
    let phc = state.lock.lock().map_err(text)?.set(&password)?;
    save_lock(&state.file, &phc)
}

#[tauri::command]
fn unlock_app(state: State<LockState>, password: String) -> Reply<()> {
    state.lock.lock().map_err(text)?.unlock(&password)
}

#[tauri::command]
fn lock_app(state: State<LockState>) -> Reply<()> {
    state.lock.lock().map_err(text)?.lock();
    Ok(())
}

#[tauri::command]
fn change_password(state: State<LockState>, current: String, new: String) -> Reply<()> {
    let phc = state.lock.lock().map_err(text)?.change(&current, &new)?;
    save_lock(&state.file, &phc)
}

#[tauri::command]
fn get_entry(lock: State<LockState>, state: State<Db>, id: String) -> Reply<Option<db::Entry>> {
    guard(&lock)?;
    db::get(&*state.0.lock().map_err(text)?, &id).map_err(text)
}

#[tauri::command]
fn list_entries(lock: State<LockState>, state: State<Db>) -> Reply<Vec<db::Entry>> {
    guard(&lock)?;
    db::list(&*state.0.lock().map_err(text)?).map_err(text)
}

#[tauri::command]
fn put_entry(lock: State<LockState>, state: State<Db>, entry: db::Entry) -> Reply<()> {
    guard(&lock)?;
    db::put(&mut *state.0.lock().map_err(text)?, &entry).map_err(text)
}

#[tauri::command]
fn purge_entry(lock: State<LockState>, state: State<Db>, id: String) -> Reply<()> {
    guard(&lock)?;
    db::purge_entry(&*state.0.lock().map_err(text)?, &id).map(|_| ()).map_err(text)
}

#[tauri::command]
fn export_backup(lock: State<LockState>, app: tauri::AppHandle, state: State<Db>, password: String) -> Reply<String> {
    guard(&lock)?;
    let contents = {
        let conn = state.0.lock().map_err(text)?;
        backup::Contents {
            entries: db::list(&conn).map_err(text)?,
            photos: db::photos(&conn, None).map_err(text)?,
            books: scrapbook::books(&conn).map_err(text)?,
            pages: scrapbook::pages(&conn, None).map_err(text)?,
            images: scrapbook::images(&conn).map_err(text)?,
        }
    };
    let file = backup::seal(&contents, &password)?;
    let stamp = std::time::UNIX_EPOCH.elapsed().map_err(text)?.as_secs();
    let path = app.path().document_dir().map_err(text)?.join(format!("evernote-backup-{stamp}.json"));
    std::fs::write(&path, file).map_err(text)?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn restore_backup(lock: State<LockState>, state: State<Db>, file: String, password: String) -> Reply<usize> {
    guard(&lock)?;
    let contents = backup::unseal(&file, &password)?;
    backup::merge(&mut *state.0.lock().map_err(text)?, &contents)
}

#[tauri::command]
fn add_photo(lock: State<LockState>, state: State<Db>, photo: db::Photo) -> Reply<()> {
    guard(&lock)?;
    db::add_photo(&*state.0.lock().map_err(text)?, &photo).map(|_| ()).map_err(text)
}

#[tauri::command]
fn list_photos(lock: State<LockState>, state: State<Db>, entry_id: String) -> Reply<Vec<db::Photo>> {
    guard(&lock)?;
    db::photos(&*state.0.lock().map_err(text)?, Some(&entry_id)).map_err(text)
}

#[tauri::command]
fn delete_photo(lock: State<LockState>, state: State<Db>, id: String) -> Reply<()> {
    guard(&lock)?;
    db::delete_photo(&*state.0.lock().map_err(text)?, &id).map(|_| ()).map_err(text)
}

#[tauri::command]
fn list_books(lock: State<LockState>, state: State<Db>) -> Reply<Vec<scrapbook::Book>> {
    guard(&lock)?;
    scrapbook::books(&*state.0.lock().map_err(text)?).map_err(text)
}

#[tauri::command]
fn put_book(lock: State<LockState>, state: State<Db>, book: scrapbook::Book) -> Reply<()> {
    guard(&lock)?;
    scrapbook::put_book(&*state.0.lock().map_err(text)?, &book).map_err(text)
}

#[tauri::command]
fn delete_book(lock: State<LockState>, state: State<Db>, id: String) -> Reply<()> {
    guard(&lock)?;
    scrapbook::delete_book(&*state.0.lock().map_err(text)?, &id).map_err(text)
}

#[tauri::command]
fn list_pages(lock: State<LockState>, state: State<Db>, book_id: String) -> Reply<Vec<scrapbook::Page>> {
    guard(&lock)?;
    scrapbook::pages(&*state.0.lock().map_err(text)?, Some(&book_id)).map_err(text)
}

#[tauri::command]
fn put_page(lock: State<LockState>, state: State<Db>, page: scrapbook::Page) -> Reply<()> {
    guard(&lock)?;
    scrapbook::put_page(&*state.0.lock().map_err(text)?, &page).map_err(text)
}

#[tauri::command]
fn delete_page(lock: State<LockState>, state: State<Db>, id: String) -> Reply<()> {
    guard(&lock)?;
    scrapbook::delete_page(&*state.0.lock().map_err(text)?, &id).map_err(text)
}

#[tauri::command]
fn add_scrap_image(lock: State<LockState>, state: State<Db>, image: scrapbook::Image) -> Reply<()> {
    guard(&lock)?;
    scrapbook::add_image(&*state.0.lock().map_err(text)?, &image).map_err(text)
}

#[tauri::command]
fn get_scrap_image(lock: State<LockState>, state: State<Db>, id: String) -> Reply<Option<scrapbook::Image>> {
    guard(&lock)?;
    scrapbook::image(&*state.0.lock().map_err(text)?, &id).map_err(text)
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let path = dir.join("journal.db");
            let key = load_key(&path)?;
            let conn = db::open(&path, &key)?;
            scrapbook::ensure(&conn)?;
            app.manage(Db(Mutex::new(conn)));

            let file = dir.join("lock.json");
            let phc = std::fs::read_to_string(&file)
                .ok()
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                .and_then(|v| v["phc"].as_str().map(String::from));
            app.manage(LockState { lock: Mutex::new(lock::Lock::new(phc)), file });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            lock_status, set_password, unlock_app, lock_app, change_password,
            get_entry, list_entries, put_entry, purge_entry, export_backup, restore_backup,
            add_photo, list_photos, delete_photo,
            list_books, put_book, delete_book, list_pages, put_page, delete_page, add_scrap_image, get_scrap_image
        ])
        .run(tauri::generate_context!())
        .expect("error while running EverNote");
}