use crate::db::{self, Entry, Photo};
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

#[derive(Serialize, Deserialize)]
pub struct Contents {
    pub entries: Vec<Entry>,
    pub photos: Vec<Photo>,
}

fn text<E: ToString>(e: E) -> String { e.to_string() }

fn cipher(password: &str, salt: &[u8]) -> Result<Aes256Gcm, String> {
    let mut key = [0u8; 32];
    Argon2::default().hash_password_into(password.as_bytes(), salt, &mut key).map_err(text)?;
    Aes256Gcm::new_from_slice(&key).map_err(text)
}

pub fn seal(contents: &Contents, password: &str) -> Result<String, String> {
    if password.chars().count() < 10 {
        return Err("Use a password of at least 10 characters.".into());
    }
    let (mut salt, mut nonce) = ([0u8; 16], [0u8; 12]);
    getrandom::getrandom(&mut salt).map_err(text)?;
    getrandom::getrandom(&mut nonce).map_err(text)?;
    let plain = serde_json::to_vec(contents).map_err(text)?;
    let data = cipher(password, &salt)?
        .encrypt(Nonce::from_slice(&nonce), plain.as_slice())
        .map_err(|_| "Could not encrypt the backup.".to_string())?;
    serde_json::to_string(&Backup { version: 2, salt, nonce, data }).map_err(text)
}

pub fn unseal(file: &str, password: &str) -> Result<Contents, String> {
    let b: Backup = serde_json::from_str(file).map_err(|_| "This is not an EverNote backup.".to_string())?;
    if b.version != 1 && b.version != 2 {
        return Err("This backup was made by a different version.".into());
    }
    let plain = cipher(password, &b.salt)?
        .decrypt(Nonce::from_slice(&b.nonce), b.data.as_slice())
        .map_err(|_| "Wrong password, or the file is damaged.".to_string())?;
    // Version 1 backups held only entries.
    if b.version == 1 {
        let entries = serde_json::from_slice(&plain).map_err(text)?;
        return Ok(Contents { entries, photos: Vec::new() });
    }
    serde_json::from_slice(&plain).map_err(text)
}

// Adds missing entries and keeps whichever copy of an entry is newer.
pub fn merge(db: &mut Connection, contents: &Contents) -> Result<usize, String> {
    let mut changed = 0;
    for entry in &contents.entries {
        let current = db::get(db, &entry.id).map_err(text)?;
        if current.map_or(true, |c| entry.updated_at > c.updated_at) {
            db::put(db, entry).map_err(text)?;
            changed += 1;
        }
    }
    for photo in &contents.photos {
        db::add_photo(db, photo).map_err(text)?;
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
        let file = seal(&Contents {
            photos: vec![Photo { id: "p".into(), entry_id: "1".into(), created_at: 1, data: vec![1, 2, 3] }],
            entries: vec![entry],
        }, "demo password").unwrap();
        assert!(unseal(&file, "wrong password").is_err());
        let path = std::env::temp_dir().join(format!("evernote-backup-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let mut conn = db::open(&path, &"11".repeat(32)).unwrap();
        let restored = unseal(&file, "demo password").unwrap();
        assert_eq!(merge(&mut conn, &restored).unwrap(), 1);
        assert_eq!(merge(&mut conn, &restored).unwrap(), 0);
        assert_eq!(db::photos(&conn, Some("1")).unwrap()[0].data, vec![1, 2, 3]);
        let _ = std::fs::remove_file(&path);
    }
}