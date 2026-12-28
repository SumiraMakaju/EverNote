use rusqlite::{params, Connection, OptionalExtension, Result};
use serde::{Deserialize, Serialize};

// Pictures are stored as bytes in the database, and travel as base64 text to the screen and into backups.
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
pub struct Book {
    pub id: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
}

// The things on a page are kept as one block of JSON, which the screen reads and writes.
#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub id: String,
    pub book_id: String,
    pub position: i64,
    pub paper: String,
    pub items_json: String,
    pub updated_at: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Image {
    pub id: String,
    pub created_at: i64,
    #[serde(with = "b64")]
    pub data: Vec<u8>,
}

// Safe to run on every start. Changing these tables later needs its own upgrade step.
const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS scrapbooks (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scrapbook_pages (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES scrapbooks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, paper TEXT NOT NULL, items_json TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scrapbook_pages_book ON scrapbook_pages(book_id, position);
CREATE TABLE IF NOT EXISTS scrap_images (
  id TEXT PRIMARY KEY, data BLOB NOT NULL, created_at INTEGER NOT NULL
);
";

pub fn ensure(db: &Connection) -> Result<()> {
    db.execute_batch(SCHEMA)?;
    tidy_images(db)?;
    Ok(())
}

// Removes pictures that no page uses any more.
pub fn tidy_images(db: &Connection) -> Result<usize> {
    db.execute(
        "DELETE FROM scrap_images WHERE NOT EXISTS
           (SELECT 1 FROM scrapbook_pages p WHERE instr(p.items_json, scrap_images.id) > 0)",
        [],
    )
}

pub fn books(db: &Connection) -> Result<Vec<Book>> {
    let mut stmt = db.prepare("SELECT id, title, created_at, updated_at FROM scrapbooks ORDER BY created_at")?;
    let rows = stmt.query_map([], |r| {
        Ok(Book { id: r.get(0)?, title: r.get(1)?, created_at: r.get(2)?, updated_at: r.get(3)? })
    })?;
    rows.collect()
}

pub fn put_book(db: &Connection, b: &Book) -> Result<()> {
    db.execute(
        "INSERT INTO scrapbooks (id, title, created_at, updated_at) VALUES (?1,?2,?3,?4)
         ON CONFLICT(id) DO UPDATE SET title=?2, updated_at=?4",
        params![b.id, b.title, b.created_at, b.updated_at],
    )?;
    Ok(())
}

pub fn delete_book(db: &Connection, id: &str) -> Result<()> {
    db.execute("DELETE FROM scrapbooks WHERE id = ?1", [id])?;
    tidy_images(db)?;
    Ok(())
}

// Pass None to get every page, for backups.
pub fn pages(db: &Connection, book_id: Option<&str>) -> Result<Vec<Page>> {
    let mut stmt = db.prepare(
        "SELECT id, book_id, position, paper, items_json, updated_at FROM scrapbook_pages
         WHERE ?1 IS NULL OR book_id = ?1 ORDER BY book_id, position",
    )?;
    let rows = stmt.query_map([book_id], |r| {
        Ok(Page {
            id: r.get(0)?, book_id: r.get(1)?, position: r.get(2)?,
            paper: r.get(3)?, items_json: r.get(4)?, updated_at: r.get(5)?,
        })
    })?;
    rows.collect()
}

pub fn put_page(db: &Connection, p: &Page) -> Result<()> {
    db.execute(
        "INSERT INTO scrapbook_pages (id, book_id, position, paper, items_json, updated_at)
         VALUES (?1,?2,?3,?4,?5,?6)
         ON CONFLICT(id) DO UPDATE SET position=?3, paper=?4, items_json=?5, updated_at=?6",
        params![p.id, p.book_id, p.position, p.paper, p.items_json, p.updated_at],
    )?;
    Ok(())
}

pub fn delete_page(db: &Connection, id: &str) -> Result<()> {
    db.execute("DELETE FROM scrapbook_pages WHERE id = ?1", [id])?;
    tidy_images(db)?;
    Ok(())
}

pub fn add_image(db: &Connection, i: &Image) -> Result<()> {
    db.execute(
        "INSERT OR IGNORE INTO scrap_images (id, data, created_at) VALUES (?1,?2,?3)",
        params![i.id, i.data, i.created_at],
    )?;
    Ok(())
}

pub fn image(db: &Connection, id: &str) -> Result<Option<Image>> {
    db.query_row("SELECT id, created_at, data FROM scrap_images WHERE id = ?1", [id], |r| {
        Ok(Image { id: r.get(0)?, created_at: r.get(1)?, data: r.get(2)? })
    })
    .optional()
}

pub fn images(db: &Connection) -> Result<Vec<Image>> {
    let mut stmt = db.prepare("SELECT id, created_at, data FROM scrap_images ORDER BY created_at")?;
    let rows = stmt.query_map([], |r| Ok(Image { id: r.get(0)?, created_at: r.get(1)?, data: r.get(2)? }))?;
    rows.collect()
}

// Used when restoring a backup: adds what is missing and keeps whichever copy is newer.
pub fn merge(db: &Connection, books: &[Book], pages: &[Page], images: &[Image]) -> Result<()> {
    for i in images {
        add_image(db, i)?;
    }
    for b in books {
        let current: Option<String> =
            db.query_row("SELECT updated_at FROM scrapbooks WHERE id = ?1", [&b.id], |r| r.get(0)).optional()?;
        if current.map_or(true, |c| b.updated_at > c) {
            put_book(db, b)?;
        }
    }
    for p in pages {
        let current: Option<String> =
            db.query_row("SELECT updated_at FROM scrapbook_pages WHERE id = ?1", [&p.id], |r| r.get(0)).optional()?;
        if current.map_or(true, |c| p.updated_at > c) {
            put_page(db, p)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn connection() -> Connection {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        ensure(&db).unwrap();
        db
    }

    fn book(id: &str, updated: &str) -> Book {
        Book { id: id.into(), title: "Demo book".into(), created_at: "a".into(), updated_at: updated.into() }
    }

    fn page(id: &str, items: &str, updated: &str) -> Page {
        Page { id: id.into(), book_id: "b1".into(), position: 0, paper: "cream".into(), items_json: items.into(), updated_at: updated.into() }
    }

    #[test]
    fn ensure_can_run_twice_and_pages_round_trip() {
        let db = connection();
        ensure(&db).unwrap();
        put_book(&db, &book("b1", "a")).unwrap();
        put_page(&db, &page("p1", "[]", "a")).unwrap();
        assert_eq!(books(&db).unwrap().len(), 1);
        assert_eq!(pages(&db, Some("b1")).unwrap()[0].paper, "cream");
        assert!(pages(&db, Some("other")).unwrap().is_empty());
    }

    #[test]
    fn unused_pictures_are_tidied_and_deleting_a_book_removes_its_pages() {
        let db = connection();
        put_book(&db, &book("b1", "a")).unwrap();
        put_page(&db, &page("p1", r#"[{"imageId":"img-used"}]"#, "a")).unwrap();
        add_image(&db, &Image { id: "img-used".into(), created_at: 1, data: vec![1] }).unwrap();
        add_image(&db, &Image { id: "img-lost".into(), created_at: 2, data: vec![2] }).unwrap();
        tidy_images(&db).unwrap();
        assert!(image(&db, "img-used").unwrap().is_some());
        assert!(image(&db, "img-lost").unwrap().is_none());
        delete_book(&db, "b1").unwrap();
        assert!(pages(&db, None).unwrap().is_empty());
        assert!(images(&db).unwrap().is_empty());
    }

    #[test]
    fn merge_keeps_the_newer_copy() {
        let db = connection();
        merge(&db, &[book("b1", "2")], &[page("p1", "[1]", "2")], &[]).unwrap();
        merge(&db, &[book("b1", "1")], &[page("p1", "[0]", "1")], &[]).unwrap();
        assert_eq!(pages(&db, None).unwrap()[0].items_json, "[1]");
        merge(&db, &[book("b1", "3")], &[page("p1", "[2]", "3")], &[]).unwrap();
        assert_eq!(pages(&db, None).unwrap()[0].items_json, "[2]");
    }
}