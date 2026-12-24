use rusqlite::{params, Connection, Result, Row};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub title: String,
    pub content: String,
    pub entry_date: String,
    pub mood: Option<String>,
    pub tags: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub document_json: Option<String>,
}

// Add new steps to the end. Never edit one that has already run.
const MIGRATIONS: &[&str] = &["
CREATE TABLE entries (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL,
  entry_date TEXT NOT NULL, mood TEXT, created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX idx_entries_date ON entries(entry_date);
CREATE TABLE tags (name TEXT PRIMARY KEY);
CREATE TABLE entry_tags (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag TEXT NOT NULL REFERENCES tags(name) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, tag)
);
", "ALTER TABLE entries ADD COLUMN document_json TEXT;", "
CREATE TABLE photos (
  id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  data BLOB NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX idx_photos_entry ON photos(entry_id);
"];

pub fn open(path: &Path, hex_key: &str) -> Result<Connection> {
    let mut db = Connection::open(path)?;
    // The key must be set before anything else touches the file.
    db.execute_batch(&format!("PRAGMA key = \"x'{hex_key}'\"; PRAGMA foreign_keys = ON;"))?;
    let version: usize = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(version) {
        let tx = db.transaction()?;
        tx.execute_batch(sql)?;
        tx.execute_batch(&format!("PRAGMA user_version = {}", i + 1))?;
        tx.commit()?;
    }
    Ok(db)
}

pub fn put(db: &mut Connection, e: &Entry) -> Result<()> {
    let tx = db.transaction()?;
    tx.execute(
        "INSERT INTO entries (id, title, content, entry_date, mood, created_at, updated_at,
           deleted_at, document_json) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
         ON CONFLICT(id) DO UPDATE SET title=?2, content=?3, entry_date=?4,
           mood=?5, updated_at=?7, deleted_at=?8, document_json=?9",
        params![e.id, e.title, e.content, e.entry_date, e.mood, e.created_at, e.updated_at, e.deleted_at, e.document_json],
    )?;
    tx.execute("DELETE FROM entry_tags WHERE entry_id = ?1", [&e.id])?;
    for tag in &e.tags {
        tx.execute("INSERT OR IGNORE INTO tags VALUES (?1)", [tag])?;
        tx.execute("INSERT OR IGNORE INTO entry_tags VALUES (?1, ?2)", params![e.id, tag])?;
    }
    tx.execute("DELETE FROM tags WHERE name NOT IN (SELECT tag FROM entry_tags)", [])?;
    tx.commit()
}

fn read(db: &Connection, row: &Row) -> Result<Entry> {
    let id: String = row.get(0)?;
    let tags = db
        .prepare("SELECT tag FROM entry_tags WHERE entry_id = ?1 ORDER BY rowid")?
        .query_map([&id], |r| r.get(0))?
        .collect::<Result<Vec<String>>>()?;
    Ok(Entry {
        id, tags,
        title: row.get(1)?, content: row.get(2)?, entry_date: row.get(3)?, mood: row.get(4)?,
        created_at: row.get(5)?, updated_at: row.get(6)?, deleted_at: row.get(7)?, document_json: row.get(8)?,
    })
}

pub fn list(db: &Connection) -> Result<Vec<Entry>> {
    let mut stmt = db.prepare("SELECT * FROM entries")?;
    let rows = stmt.query_map([], |r| read(db, r))?;
    rows.collect()
}

pub fn get(db: &Connection, id: &str) -> Result<Option<Entry>> {
    let mut stmt = db.prepare("SELECT * FROM entries WHERE id = ?1")?;
    let mut rows = stmt.query_map([id], |r| read(db, r))?;
    rows.next().transpose()
}

// Sent to the screen and into backups as base64 text, stored as raw bytes.
mod b64 {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use serde::{de::Error, Deserialize, Deserializer, Serializer};
    pub fn serialize<S: Serializer>(v: &[u8], s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&STANDARD.encode(v))
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Vec<u8>, D::Error> {
        STANDARD.decode(String::deserialize(d)?).map_err(D::Error::custom)
    }
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Photo {
    pub id: String,
    pub entry_id: String,
    pub created_at: i64,
    #[serde(with = "b64")]
    pub data: Vec<u8>,
}

pub fn add_photo(db: &Connection, p: &Photo) -> Result<usize> {
    db.execute(
        "INSERT OR IGNORE INTO photos (id, entry_id, data, created_at) VALUES (?1,?2,?3,?4)",
        params![p.id, p.entry_id, p.data, p.created_at],
    )
}

// Pass None to get every photo, for backups.
pub fn photos(db: &Connection, entry_id: Option<&str>) -> Result<Vec<Photo>> {
    let mut stmt = db.prepare(
        "SELECT id, entry_id, created_at, data FROM photos
         WHERE ?1 IS NULL OR entry_id = ?1 ORDER BY created_at",
    )?;
    let rows = stmt.query_map([entry_id], |r| {
        Ok(Photo { id: r.get(0)?, entry_id: r.get(1)?, created_at: r.get(2)?, data: r.get(3)? })
    })?;
    rows.collect()
}

pub fn delete_photo(db: &Connection, id: &str) -> Result<usize> {
    db.execute("DELETE FROM photos WHERE id = ?1", [id])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upgrades_a_first_version_database() {
        let path = std::env::temp_dir().join(format!("evernote-upgrade-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let key = "33".repeat(32);
        let old = Connection::open(&path).unwrap();
        old.execute_batch(&format!("PRAGMA key = \"x'{key}'\"; {} PRAGMA user_version = 1;", MIGRATIONS[0])).unwrap();
        old.execute_batch("INSERT INTO entries VALUES ('1','Demo','Demo','2026-12-12',NULL,'a','a',NULL);").unwrap();
        drop(old);
        let db = open(&path, &key).unwrap();
        assert!(get(&db, "1").unwrap().unwrap().document_json.is_none());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn persists_encrypted() {
        let path = std::env::temp_dir().join(format!("evernote-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let key = "11".repeat(32);
        let entry = Entry {
            id: "1".into(), title: "Demo entry".into(), content: "Demo".into(),
            entry_date: "2026-12-12".into(), mood: None, tags: vec!["demo".into()],
            created_at: "a".into(), updated_at: "a".into(), deleted_at: None, document_json: Some("{}".into()),
        };
        put(&mut open(&path, &key).unwrap(), &entry).unwrap();
        let db = open(&path, &key).unwrap();
        assert_eq!(get(&db, "1").unwrap().unwrap().tags, vec!["demo"]);
        assert_eq!(list(&db).unwrap().len(), 1);
        assert!(open(&path, &"22".repeat(32)).is_err());
        assert!(!std::fs::read(&path).unwrap().starts_with(b"SQLite format 3"));
        let _ = std::fs::remove_file(&path);
    }
}

// Erases an entry for good, but only if it is already in the trash.
// Its photos and tag links are removed with it.
pub fn purge_entry(db: &Connection, id: &str) -> Result<usize> {
    let removed = db.execute("DELETE FROM entries WHERE id = ?1 AND deleted_at IS NOT NULL", [id])?;
    db.execute("DELETE FROM tags WHERE name NOT IN (SELECT tag FROM entry_tags)", [])?;
    Ok(removed)
}