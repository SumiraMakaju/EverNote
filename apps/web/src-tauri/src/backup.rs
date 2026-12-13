use crate::db::{self, Entry};
use aes_gcm::{aead::Aead, Aes256Gcm, KeyInit, Nonce};
use argon2::Argon2;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct Backup {
    version: u32,
    salt: [u8; 16],
    nonce: [u8; 12],
    data: Vec<u8>,
}

fn text<E: ToString>(e: E) -> String { e.to_string() }

fn cipher(password: &str, salt: &[u8]) -> Result<Aes256Gcm, String> {
    let mut key = [0u8; 32];
    Argon2::default().hash_password_into(password.as_bytes(), salt, &mut key).map_err(text)?;
    Aes256Gcm::new_from_slice(&key).map_err(text)
}

pub fn seal(entries: &[Entry], password: &str) -> Result<String, String> {
    if password.chars().count() < 10 {
        return Err("Use a password of at least 10 characters.".into());
    }
    let (mut salt, mut nonce) = ([0u8; 16], [0u8; 12]);
    getrandom::getrandom(&mut salt).map_err(text)?;
    getrandom::getrandom(&mut nonce).map_err(text)?;
    let plain = serde_json::to_vec(entries).map_err(text)?;
    let data = cipher(password, &salt)?
        .encrypt(Nonce::from_slice(&nonce), plain.as_slice())
        .map_err(|_| "Could not encrypt the backup.".to_string())?;
    serde_json::to_string(&Backup { version: 1, salt, nonce, data }).map_err(text)
}

pub fn unseal(file: &str, password: &str) -> Result<Vec<Entry>, String> {
    let b: Backup = serde_json::from_str(file).map_err(|_| "This is not an EverNote backup.".to_string())?;
    if b.version != 1 {
        return Err("This backup was made by a different version.".into());
    }
    let plain = cipher(password, &b.salt)?
        .decrypt(Nonce::from_slice(&b.nonce), b.data.as_slice())
        .map_err(|_| "Wrong password, or the file is damaged.".to_string())?;
    serde_json::from_slice(&plain).map_err(text)
}

// Adds missing entries and keeps whichever copy of an entry is newer.
pub fn merge(db: &mut Connection, entries: &[Entry]) -> Result<usize, String> {
    let mut changed = 0;
    for entry in entries {
        let current = db::get(db, &entry.id).map_err(text)?;
        if current.map_or(true, |c| entry.updated_at > c.updated_at) {
            db::put(db, entry).map_err(text)?;
            changed += 1;
        }
    }
    Ok(changed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let entry = Entry {
            id: "1".into(), title: "Demo entry".into(), content: "Demo".into(),
            entry_date: "2026-12-12".into(), mood: None, tags: vec!["demo".into()],
            created_at: "a".into(), updated_at: "b".into(), deleted_at: None, document_json: None,
        };
        let file = seal(&[entry], "demo password").unwrap();
        assert!(unseal(&file, "wrong password").is_err());
        let path = std::env::temp_dir().join(format!("evernote-backup-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let mut conn = db::open(&path, &"11".repeat(32)).unwrap();
        let restored = unseal(&file, "demo password").unwrap();
        assert_eq!(merge(&mut conn, &restored).unwrap(), 1);
        assert_eq!(merge(&mut conn, &restored).unwrap(), 0);
        let _ = std::fs::remove_file(&path);
    }
}
