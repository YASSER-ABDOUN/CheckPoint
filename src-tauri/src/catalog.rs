use crate::{
    db::{sql, Db},
    model::*,
    security::*,
};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

// Never use a digest of frontend data as a launch identity. This index covers
// the exact DPAPI blobs and ordering in one stored revision.
#[derive(Serialize, Deserialize)]
struct Index {
    id: String,
    project: String,
    slot: i64,
    kind: String,
    updated: i64,
    hash: Vec<u8>,
    summary: Details,
    names: Vec<Item>,
}
impl Db {
    fn fingerprint(&self, key: &str) -> Res<Vec<u8>> {
        let mut h = Sha256::new();
        let mut st=sql(self.0.prepare("SELECT -1, details FROM saves WHERE id=?1 UNION ALL SELECT idx,data FROM items WHERE owner=?1 ORDER BY 1"))?;
        let mut rows = sql(st.query([key]))?;
        while let Some(row) = sql(rows.next())? {
            let idx: i64 = sql(row.get(0))?;
            let bytes: Vec<u8> = sql(row.get(1))?;
            h.update(idx.to_le_bytes());
            h.update((bytes.len() as u64).to_le_bytes());
            h.update(bytes)
        }
        Ok(h.finalize().to_vec())
    }
    pub(crate) fn migrate_pins(&self) -> Res<()> {
        let mut pins = std::collections::HashSet::new();
        for key in self.ids()? {
            let pinned = match self.entry(&key)? {
                Some(e) => e.summary.pinned,
                None => self.raw_save(&key)?.details.pinned,
            };
            if pinned {
                pins.insert(key);
            }
        }
        if pins.is_empty() {
            sql(self.0.execute("DELETE FROM vault WHERE id='home-pins'", []))?;
            return Ok(());
        }
        self.put("home-pins", &pins)
    }
    fn pins(&self) -> Res<std::collections::HashSet<String>> {
        Ok(self.get("home-pins")?.unwrap_or_default())
    }
    pub fn capture_time(&self, s: &Save) -> Res<i64> {
        Ok(sql(self
            .0
            .query_row(
                "SELECT captured FROM capture_order WHERE owner=?",
                [&s.id],
                |r| r.get::<_, i64>(0),
            )
            .optional())?
        .unwrap_or(if s.details.captured > 0 {
            s.details.captured
        } else {
            s.created
        }))
    }
    pub(crate) fn index(&self, s: &Save) -> Res<()> {
        let at = if s.details.captured > 0 {
            s.details.captured
        } else {
            self.capture_time(s)?
        };
        sql(self.0.execute(
            "INSERT OR REPLACE INTO capture_order VALUES(?,?)",
            params![s.id, at],
        ))?;
        if self.entry(&s.id)?.is_some_and(|e| e.summary.pinned) != s.details.pinned {
            let mut pins = self.pins()?;
            if s.details.pinned {
                pins.insert(s.id.clone());
            } else {
                pins.remove(&s.id);
            }
            self.put("home-pins", &pins)?;
        }
        self.index_text(s)?;
        let mut summary = s.details.clone();
        summary.captured = at;
        summary.shot.clear();
        summary.git.clear();
        for v in [
            &mut summary.description,
            &mut summary.notes,
            &mut summary.task,
            &mut summary.next,
            &mut summary.blockers,
        ] {
            *v = v.chars().take(200).collect();
        }
        let names = s
            .items
            .iter()
            .map(|i| Item {
                kind: i.kind.clone(),
                name: i.name.chars().take(90).collect(),
                ..Default::default()
            })
            .collect();
        let data = Index {
            id: s.id.clone(),
            project: s.project.clone(),
            slot: s.slot,
            kind: s.kind.clone(),
            updated: s.updated,
            hash: self.fingerprint(&s.id)?,
            summary,
            names,
        };
        sql(self.0.execute(
            "INSERT OR REPLACE INTO catalog VALUES(?,?)",
            params![s.id, seal(&data)?],
        ))?;
        Ok(())
    }
    fn entry(&self, key: &str) -> Res<Option<Index>> {
        sql(self
            .0
            .query_row("SELECT data FROM catalog WHERE owner=?", [key], |r| {
                r.get::<_, Vec<u8>>(0)
            })
            .optional())?
        .map(|b| read(&b))
        .transpose()
    }
    pub fn save(&self, key: &str) -> Res<Save> {
        let s = self.raw_save(key)?;
        if let Some(meta) = self.entry(key)? {
            check(
                meta.id == s.id
                    && meta.project == s.project
                    && meta.slot == s.slot
                    && meta.kind == s.kind
                    && meta.updated == s.updated
                    && meta.hash == self.fingerprint(key)?,
                "CP-101 · Save integrity check failed",
            )?;
        }
        Ok(s)
    }
    pub fn page(&self, offset: usize) -> Res<Vec<Save>> {
        check(offset < 10_000_000, "Invalid page")?;
        let mut st=sql(self.0.prepare("SELECT id,created,restored,deleted,updated FROM saves JOIN capture_order ON owner=id ORDER BY captured DESC,saves.rowid DESC LIMIT 40 OFFSET ?"))?;
        let rows = sql(sql(st.query_map([offset as i64], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, i64>(4)?,
            ))
        }))?
        .collect::<rusqlite::Result<Vec<_>>>())?;
        self.summaries(rows)
    }
    fn summaries(&self, rows: Vec<(String, i64, i64, i64, i64)>) -> Res<Vec<Save>> {
        let mut result = Vec::new();
        for (id, created, restored, deleted, updated) in rows {
            let e = if let Some(e) = self.entry(&id)? {
                e
            } else {
                // Only legacy rows lack an entry. Backfill on demand atomically.
                let tx = sql(self.0.unchecked_transaction())?;
                let s = self.raw_save(&id)?;
                self.index(&s)?;
                sql(tx.commit())?;
                self.entry(&id)?.ok_or("CP-101")?
            };
            check(e.id == id && e.updated == updated, "Refresh library")?;
            result.push(Save {
                id,
                created,
                restored,
                deleted,
                updated,
                project: e.project,
                slot: e.slot,
                kind: e.kind,
                details: e.summary,
                items: e.names,
            });
        }
        Ok(result)
    }
    pub fn ids(&self) -> Res<Vec<String>> {
        let mut st = sql(self.0.prepare("SELECT id FROM saves ORDER BY rowid"))?;
        let rows = sql(st.query_map([], |r| r.get(0)))?;
        sql(rows.collect())
    }
    pub(crate) fn entry_protected(&self, k: &str) -> Res<bool> {
        match self.entry(k)? {
            Some(e) if e.id == k => Ok(e.summary.protected),
            _ => Ok(self.save(k)?.details.protected),
        }
    }
    pub fn occupied(&self) -> Res<Vec<(String, i64)>> {
        let mut st = sql(self
            .0
            .prepare("SELECT project,slot FROM saves WHERE deleted=0 AND kind='manual'"))?;
        let rows = sql(st.query_map([], |r| Ok((r.get(0)?, r.get(1)?))))?;
        sql(rows.collect())
    }
}

#[derive(Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Query {
    page: String,
    project: String,
    query: String,
    filter: String,
    sort: String,
    tag: String,
    omit: String,
}
impl Default for Query {
    fn default() -> Self {
        Self {
            page: "All Checkpoints".into(),
            project: String::new(),
            query: String::new(),
            filter: "All types".into(),
            sort: "Date".into(),
            tag: String::new(),
            omit: String::new(),
        }
    }
}
fn tag_match(tags: &str, query: &str) -> bool {
    let split = |c: char| matches!(c, ',' | '،' | ';' | '\n');
    query
        .split(split)
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .all(|q| tags.split(split).any(|t| t.trim() == q))
}
fn normalize(s: &str) -> String {
    use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};
    s.nfkd()
        .filter(|c| !is_combining_mark(*c) && *c != 'ـ')
        .flat_map(char::to_lowercase)
        .collect()
}
// The in-memory search cache is bounded and keyed by the exact protected bytes.
// No launch identities or thumbnails ever enter it.
use std::sync::{Arc, LazyLock, Mutex};
#[derive(Serialize, Deserialize)]
struct SearchRow {
    id: String,
    revision: i64,
    name: String,
    tags: String,
    pinned: bool,
    protected: bool,
    favorite: bool,
    imported: bool,
    text: String,
}
#[derive(Default)]
struct SearchCache {
    entries: std::collections::HashMap<[u8; 32], Arc<SearchRow>>,
    order: std::collections::VecDeque<([u8; 32], usize)>,
    bytes: usize,
}
static CACHE: LazyLock<Mutex<SearchCache>> = LazyLock::new(|| Mutex::new(SearchCache::default()));
pub fn clear_cache() {
    if let Ok(mut c) = CACHE.lock() {
        *c = SearchCache::default()
    }
}
impl Db {
    fn search_row(
        &self,
        k: &str,
        rev: i64,
        blob: Option<Vec<u8>>,
        cache: bool,
    ) -> Res<Arc<SearchRow>> {
        let Some(blob) = blob else {
            return self.index_text(&self.save(k)?);
        };
        let digest: [u8; 32] = Sha256::digest(&blob).into();
        if cache {
            if let Some(row) = CACHE
                .lock()
                .map_err(|_| "Refresh library")?
                .entries
                .get(&digest)
                .cloned()
            {
                check(row.id == k && row.revision == rev, "Refresh library")?;
                return Ok(row);
            }
        }
        let row: Arc<SearchRow> = match read::<SearchRow>(&blob) {
            Ok(data) => Arc::new(data),
            Err(_) => {
                let _: String = read(&blob)?;
                return self.index_text(&self.save(k)?);
            }
        };
        check(row.id == k && row.revision == rev, "Refresh library")?;
        if cache && blob.len() <= 256 * 1024 {
            let mut c = CACHE.lock().map_err(|_| "Refresh library")?;
            if !c.entries.contains_key(&digest) {
                while c.entries.len() >= 12288 || c.bytes + blob.len() > 12 * 1024 * 1024 {
                    let Some((old, size)) = c.order.pop_front() else {
                        break;
                    };
                    c.entries.remove(&old);
                    c.bytes -= size;
                }
                c.order.push_back((digest, blob.len()));
                c.bytes += blob.len();
                c.entries.insert(digest, row.clone());
            }
        }
        Ok(row)
    }
    fn index_text(&self, s: &Save) -> Res<Arc<SearchRow>> {
        let d = &s.details;
        let text = normalize(
            &[
                &d.name,
                &d.description,
                &d.notes,
                &d.task,
                &d.next,
                &d.blockers,
                &d.tags,
            ]
            .into_iter()
            .chain(s.items.iter().map(|i| &i.name))
            .map(String::as_str)
            .collect::<Vec<_>>()
            .join(" "),
        );
        let entry = SearchRow {
            id: s.id.clone(),
            revision: s.updated,
            name: normalize(&d.name),
            tags: normalize(&d.tags),
            pinned: d.pinned,
            protected: d.protected,
            favorite: d.favorite,
            imported: d.imported,
            text,
        };
        sql(self.0.execute(
            "INSERT OR REPLACE INTO search_data VALUES(?,?)",
            params![s.id, seal(&entry)?],
        ))?;
        Ok(Arc::new(entry))
    }
    pub fn selected(&self, ids: Vec<String>) -> Res<Vec<Save>> {
        check(ids.len() <= 100, "Invalid page")?;
        let mut q = sql(self
            .0
            .prepare("SELECT id,created,restored,deleted,updated FROM saves WHERE id=?"))?;
        let mut rows = vec![];
        for id in ids {
            if let Some(row) = sql(q
                .query_row([id], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
                })
                .optional())?
            {
                rows.push(row)
            }
        }
        self.summaries(rows)
    }
    pub fn query(&self, q: Query) -> Res<Vec<(String, i64)>> {
        let cache = !self.prefs()?.privacy;
        let projects: std::collections::HashMap<_, _> = self
            .projects()?
            .into_iter()
            .map(|p| (p.id, (p.archived, normalize(&p.name))))
            .collect();
        let words = normalize(q.query.trim());
        let tags = normalize(q.tag.trim());
        let pins = self.pins()?;
        let simple = words.is_empty()
            && tags.is_empty()
            && q.filter == "All types"
            && q.sort == "Date"
            && q.page != "Favorites";
        let (data, join) = if simple {
            ("NULL", "")
        } else {
            ("x.data", "LEFT JOIN search_data x ON x.owner=s.id")
        };
        let mut st=sql(self.0.prepare(&format!("SELECT s.id,s.updated,s.project,s.kind,s.slot,{data},c.captured FROM saves s JOIN capture_order c ON c.owner=s.id {join} WHERE (s.deleted>0)=?1 AND (?2='' OR s.project=?2) AND s.id<>?3 ORDER BY c.captured DESC,s.rowid DESC")))?;
        let mut rows = sql(st.query(params![q.page == "Recently Deleted", q.project, q.omit]))?;
        let mut hits = vec![];
        while let Some(row) = sql(rows.next())? {
            let k: String = sql(row.get(0))?;
            if simple && q.page == "Home" && hits.len() >= 12 && !pins.contains(&k) {
                continue;
            }
            let updated: i64 = sql(row.get(1))?;
            let project: String = sql(row.get(2))?;
            let kind: String = sql(row.get(3))?;
            let slot: i64 = sql(row.get(4))?;
            let Some((archived, project_name)) = projects.get(&project) else {
                continue;
            };
            if q.page != "Recently Deleted"
                && q.page != "Compare"
                && *archived
                && q.project.is_empty()
            {
                continue;
            }
            let mut name = String::new();
            let mut pin = pins.contains(&k);
            if !simple {
                let d = self.search_row(&k, updated, sql(row.get(5))?, cache)?;
                if q.page == "Favorites" && !d.favorite
                    || !tag_match(&d.tags, &tags)
                    || !match q.filter.as_str() {
                        "All types" => true,
                        "Protected" => d.protected,
                        "Imported" => d.imported,
                        "Favorites" => d.favorite,
                        other => kind == other,
                    }
                {
                    continue;
                }
                if !words
                    .split_whitespace()
                    .all(|word| project_name.contains(word) || d.text.contains(word))
                {
                    continue;
                }
                pin = d.pinned;
                if q.sort == "Name" {
                    name = d.name.clone()
                }
            }
            let captured: i64 = sql(row.get(6))?;
            hits.push((k, updated, pin, name, slot, captured));
            if q.page == "Home" && q.sort == "Date" && hits.len() == 12 && pins.is_empty() {
                break;
            }
        }
        hits.sort_by(|a, b| {
            b.2.cmp(&a.2).then_with(|| match q.sort.as_str() {
                "Name" => a.3.cmp(&b.3),
                "Slot" => a.4.cmp(&b.4),
                _ => b.5.cmp(&a.5),
            })
        });
        if q.page == "Home" {
            hits.truncate(12);
        }
        Ok(hits.into_iter().map(|(k, ts, ..)| (k, ts)).collect())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn deep_search() -> Res<()> {
        let db = Db::open(std::path::Path::new(":memory:"))?;
        let project = db.projects()?[0].id.clone();
        let k = db.write(
            Save {
                kind: "manual".into(),
                slot: 1,
                project,
                details: Details {
                    name: "fixture".into(),
                    notes: format!("{} École كِتاب", "x".repeat(600)),
                    ..Default::default()
                },
                ..Default::default()
            },
            "Created",
        )?;
        let q = Query {
            query: "ecole كتاب".into(),
            ..Default::default()
        };
        assert_eq!(db.query(q)?[0].0, k);
        let bytes: Vec<u8> =
            db.0.query_row("SELECT data FROM search_data", [], |r| r.get(0))
                .unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("ecole"));
        db.status(&k, "Trash")?;
        assert!(db
            .query(Query {
                page: "Home".into(),
                ..Default::default()
            })?
            .is_empty());
        Ok(())
    }
}
