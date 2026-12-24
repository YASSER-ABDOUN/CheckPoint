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
    pub(crate) fn index(&self, s: &Save) -> Res<()> {
        let mut summary = s.details.clone();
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
        let mut st=sql(self.0.prepare("SELECT id,created,restored,deleted,updated FROM saves ORDER BY updated DESC,rowid DESC LIMIT 40 OFFSET ?"))?;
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
