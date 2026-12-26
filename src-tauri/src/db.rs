use crate::{model::*, security::*};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{de::DeserializeOwned, Serialize};
use std::path::Path;
pub fn sql<T>(result: rusqlite::Result<T>) -> Res<T> {
    result.map_err(|_| "Local database unavailable. Check free space and file permissions.".into())
}
pub struct Db(pub Connection);
const PLATFORM_ID: i32 = if cfg!(windows) {
    0x43505733
} else if cfg!(target_os = "macos") {
    0x43504d33
} else {
    0x43504c33
};
pub fn local_format(c: &Connection) -> Res<()> {
    let marker: i32 = sql(c.query_row("PRAGMA application_id", [], |r| r.get(0)))?;
    check(
        marker == PLATFORM_ID || marker == 0 && cfg!(any(test, windows)),
        "Use a portable backup from the original computer",
    )
}
impl Db {
    pub fn open(path: &Path) -> Res<Self> {
        let db = Self(sql(Connection::open(path))?);
        let c = &db.0;
        sql(c.execute_batch("PRAGMA busy_timeout=15000;PRAGMA foreign_keys=ON;PRAGMA secure_delete=ON;PRAGMA trusted_schema=OFF;"))?;
        let version = || sql(c.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0)));
        let populated = || {
            sql(
                c.query_row("SELECT EXISTS(SELECT 1 FROM projects)", [], |r| {
                    r.get::<_, bool>(0)
                }),
            )
        };
        if version()? != 0 {
            local_format(c)?;
        }
        // Normal IPC opens never contend for the writer lock.
        if version()? == 4 && populated()? {
            return Ok(db);
        }
        let tx = db.writer()?;
        let v = version()?;
        if v != 0 {
            local_format(c)?;
        }
        check((0..=4).contains(&v), "Newer database version")?;
        if v == 0 {
            check(
                !sql(c.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%')",
                    [],
                    |r| r.get::<_, bool>(0),
                ))?,
                "Unrecognized database",
            )?;
        }
        if (1..4).contains(&v) && path.is_file() {
            // SQLite backup cannot read from a connection holding a write
            // transaction. A read-only peer sees the last committed state.
            let reader = sql(Connection::open_with_flags(
                path,
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
            ))?;
            let copy = path.with_extension(format!(
                "before-v{}-{}.sqlite",
                if v < 3 { 3 } else { 4 },
                id()
            ));
            sql(reader.backup("main", &copy, None::<fn(rusqlite::backup::Progress)>))?;
            let b = sql(Connection::open_with_flags(
                copy,
                rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
            ))?;
            check(
                sql(b.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0)))? == "ok",
                "Backup integrity failed",
            )?;
        }
        if v == 0 {
            sql(tx.execute_batch(include_str!("../migrations/001.sql")))?;
        }
        if v < 2 {
            sql(tx.execute_batch(include_str!("../migrations/002.sql")))?;
        }
        if v < 3 {
            sql(tx.execute_batch(include_str!("../migrations/003.sql")))?;
            sql(tx.pragma_update(None, "application_id", PLATFORM_ID))?;
            for mut p in db.projects()? {
                if p.scope.is_empty() {
                    p.scope = DEFAULT_SCOPE.into();
                    sql(tx.execute(
                        "UPDATE projects SET data=? WHERE id=?",
                        params![seal(&p)?, p.id],
                    ))?;
                }
            }
        }
        if v < 4 {
            sql(tx.execute_batch(include_str!("../migrations/004.sql")))?;
            db.migrate_pins()?;
        }
        if !populated()? {
            db.project(Project {
                name: "Personal Workspace".into(),
                color: "#108575".into(),
                icon: "Layers".into(),
                ..Default::default()
            })?;
        }
        sql(tx.commit())?;
        Ok(db)
    }
    pub fn writer(&self) -> Res<rusqlite::Transaction<'_>> {
        sql(rusqlite::Transaction::new_unchecked(
            &self.0,
            rusqlite::TransactionBehavior::Immediate,
        ))
    }
    pub fn put<T: Serialize>(&self, k: &str, v: &T) -> Res<()> {
        sql(self.0.execute(
            "INSERT OR REPLACE INTO vault VALUES(?1,?2)",
            params![k, seal(v)?],
        ))?;
        Ok(())
    }
    pub fn get<T: DeserializeOwned>(&self, k: &str) -> Res<Option<T>> {
        sql(self
            .0
            .query_row("SELECT data FROM vault WHERE id=?", [k], |r| {
                r.get::<_, Vec<u8>>(0)
            })
            .optional())?
        .map(|data| read(&data))
        .transpose()
    }
    pub fn prefs(&self) -> Res<Prefs> {
        Ok(self.get("prefs")?.unwrap_or_default())
    }
    fn records<T: DeserializeOwned>(&self, q: &str, key: &str) -> Res<Vec<T>> {
        let mut st = sql(self.0.prepare(q))?;
        let data = sql(st.query_map([key], |r| r.get::<_, Vec<u8>>(0)))?;
        data.map(|x| read(&sql(x)?)).collect()
    }
    pub fn projects(&self) -> Res<Vec<Project>> {
        self.records("SELECT data FROM projects WHERE id<>? ORDER BY rowid", "")
    }
    pub fn find(&self, k: &str) -> Res<Project> {
        self.records("SELECT data FROM projects WHERE id=?", k)?
            .pop()
            .ok_or("Project unavailable".into())
    }
    pub fn project(&self, mut p: Project) -> Res<String> {
        if p.scope.is_empty() {
            p.scope = DEFAULT_SCOPE.into()
        }
        check(
            matches!(
                p.scope.as_str(),
                "project" | "workspace" | "applications" | "custom"
            ) && valid(&p.name, 256)
                && !p.name.trim().is_empty()
                && valid(&p.path, 32767)
                && p.auto <= 10080
                && p.skip.len() <= 10
                && serde_json::to_vec(&p).is_ok_and(|v| v.len() < 128000),
            "Invalid project",
        )?;
        if p.id.is_empty() {
            p.id = id();
            p.slots = 10
        } else {
            let old = self.find(&p.id)?;
            if p.archived && !old.archived {
                check(
                    self.projects()?
                        .iter()
                        .any(|other| other.id != p.id && !other.archived),
                    "Keep one active project",
                )?;
            }
            check(
                (old.slots..=old.slots + 1).contains(&p.slots),
                "Invalid slot count",
            )?;
        }
        p.updated = now().max(p.updated.saturating_add(1));
        sql(self.0.execute(
            "INSERT INTO projects VALUES(?1,?2) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
            params![p.id, seal(&p)?],
        ))?;
        Ok(p.id)
    }
    pub fn versions(&self, k: &str) -> Res<Vec<Save>> {
        self.records(
            "SELECT data FROM versions WHERE owner=? ORDER BY id DESC",
            k,
        )
    }
    pub(crate) fn raw_save(&self, k: &str) -> Res<Save> {
        let mut s = sql(self
            .0
            .query_row("SELECT * FROM saves WHERE id=?", [k], |r| {
                Ok(Save {
                    id: r.get(0)?,
                    project: r.get(1)?,
                    slot: r.get(2)?,
                    kind: r.get(3)?,
                    created: r.get(4)?,
                    updated: r.get(5)?,
                    restored: r.get(6)?,
                    deleted: r.get(7)?,
                    details: Default::default(),
                    items: vec![],
                })
            }))?;
        s.details = read(&sql(self.0.query_row(
            "SELECT details FROM saves WHERE id=?",
            [k],
            |r| r.get::<_, Vec<u8>>(0),
        ))?)?;
        s.items = self.records("SELECT data FROM items WHERE owner=? ORDER BY idx", k)?;
        Ok(s)
    }
    pub fn library(&self) -> Res<Library> {
        let saves = self.page(0)?;
        let mut st = sql(self
            .0
            .prepare("SELECT * FROM events ORDER BY time DESC,rowid DESC LIMIT 1000"))?;
        let events = sql(sql(st.query_map([], |r| {
            Ok(Event {
                time: r.get(0)?,
                target: r.get(1)?,
                action: r.get(2)?,
            })
        }))?
        .collect())?;
        let mut stats=sql(self.0.prepare("SELECT project,count(*),max(captured) FROM saves JOIN capture_order ON owner=id WHERE deleted=0 GROUP BY project"))?;
        let stats =
            sql(sql(stats.query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?)))))?.collect())?;
        Ok(Library {
            stats,
            capabilities: crate::capabilities::report(),
            total: sql(self
                .0
                .query_row("SELECT count(*) FROM saves", [], |r| r.get::<_, i64>(0)))?
                as usize,
            occupied: self.occupied()?,
            projects: self.projects()?,
            saves,
            prefs: self.prefs()?,
            events,
            bytes: sql(self.0.query_row(
                "SELECT page_count*page_size FROM pragma_page_count,pragma_page_size",
                [],
                |r| r.get::<_, i64>(0),
            ))? as u64,
        })
    }
    pub fn event(&self, k: &str, a: &str) -> Res<()> {
        sql(self
            .0
            .execute("INSERT INTO events VALUES(?,?,?)", params![now(), k, a]))?;
        Ok(())
    }
    pub fn free(&self, p: &mut Project) -> Res<i64> {
        let mut st = sql(self
            .0
            .prepare("SELECT slot FROM saves WHERE project=? AND kind='manual' AND deleted=0"))?;
        let taken = sql(sql(st.query_map([&p.id], |r| r.get::<_, i64>(0)))?
            .collect::<rusqlite::Result<std::collections::HashSet<_>>>())?;
        let n = (1..).find(|n| !taken.contains(n)).unwrap_or(1);
        p.slots = p.slots.max(n);
        Ok(n)
    }
    pub fn duplicate_project(&self, key: &str) -> Res<String> {
        let tx = sql(self.0.unchecked_transaction())?;
        let mut p = self.find(key)?;
        let slots = p.slots;
        p.id.clear();
        p.name.push_str(" (2)");
        p.auto = 0;
        p.archived = false;
        let new_id = self.project(p)?;
        let mut copy = self.find(&new_id)?;
        copy.slots = slots;
        sql(self.0.execute(
            "UPDATE projects SET data=? WHERE id=?",
            params![seal(&copy)?, new_id],
        ))?;
        let mut st = sql(self
            .0
            .prepare("SELECT id FROM saves WHERE project=? AND deleted=0 AND kind='manual'"))?;
        let ids = sql(sql(st.query_map([key], |row| row.get::<_, String>(0)))?
            .collect::<rusqlite::Result<Vec<_>>>())?;
        for old in ids {
            let mut s = self.save(&old)?;
            s.id.clear();
            s.project.clone_from(&new_id);
            self.write_in_transaction(s, "Created")?;
        }
        sql(tx.commit())?;
        Ok(new_id)
    }
    pub fn write(&self, s: Save, action: &str) -> Res<String> {
        let tx = sql(rusqlite::Transaction::new_unchecked(
            &self.0,
            rusqlite::TransactionBehavior::Immediate,
        ))?;
        let key = self.write_in_transaction(s, action)?;
        sql(tx.commit())?;
        Ok(key)
    }
    pub(crate) fn write_in_transaction(&self, mut s: Save, action: &str) -> Res<String> {
        let prefs = self.prefs()?;
        let mut p = self.find(&s.project)?;
        let old_slots = p.slots;
        let mut rewrite_items = true;
        s.details.validate()?;
        check(s.items.len() <= 1000, "Too many captured items")?;
        for i in &s.items {
            i.validate()?;
        }
        let time = if s.id.is_empty() {
            now()
        } else {
            now().max(s.updated.saturating_add(1))
        };
        if s.id.is_empty() {
            s.details.captured = time;
            s.id = id();
            s.created = time;
            s.deleted = 0;
            s.restored = 0;
            if s.kind == "manual" {
                if s.slot == 0 {
                    s.slot = self.free(&mut p)?;
                }
                check((1..=p.slots).contains(&s.slot), "Choose an available slot")?;
            } else {
                check(
                    matches!(s.kind.as_str(), "auto" | "quick")
                        && !s.details.protected
                        && s.slot == 0,
                    "Unknown save type",
                )?;
                if s.kind == "auto" {
                    check(
                        p.auto > 0 && !prefs.paused && prefs.approved,
                        "Automatic saving is disabled",
                    )?;
                    let last=sql(self.0.query_row("SELECT id FROM saves WHERE project=? AND kind='auto' AND deleted=0 ORDER BY created DESC,rowid DESC LIMIT 1",[&p.id],|r|r.get::<_,String>(0)).optional())?;
                    if let Some(k) = last {
                        let prev = self.save(&k)?;
                        if equivalent(&prev.items, &s.items) && prev.details.git == s.details.git {
                            return Ok(k);
                        }
                    }
                }
            }
        } else {
            let prev = self.save(&s.id)?;
            check(
                prev.updated == s.updated
                    && prev.deleted == 0
                    && prev.project == s.project
                    && prev.slot == s.slot
                    && prev.kind == s.kind,
                "This save changed. Refresh and retry.",
            )?;
            if action == "Unlock" {
                let mut copy = prev.clone();
                copy.details.protected = false;
                s = copy;
            } else {
                check(!prev.details.protected, "Unlock the checkpoint first")?;
                check(
                    action == "Edit" || (action == "Overwrite" && prev.kind == "manual"),
                    "Confirm overwrite",
                )?;
                if action == "Edit" {
                    s.items = prev.items.clone();
                    s.details.imported = prev.details.imported;
                    s.details.git.clone_from(&prev.details.git);
                }
            }
            s.created = prev.created;
            s.restored = prev.restored;
            s.deleted = 0;
            rewrite_items = action == "Overwrite";
            s.details.captured = if rewrite_items {
                time
            } else {
                self.capture_time(&prev)?
            };
            let mut content = prev.details.clone();
            content.captured = s.details.captured;
            content.favorite = s.details.favorite;
            content.pinned = s.details.pinned;
            content.protected = s.details.protected;
            if rewrite_items || content != s.details {
                sql(self.0.execute(
                    "INSERT INTO versions(owner,data) VALUES(?,?)",
                    params![s.id, seal(&prev)?],
                ))?;
                sql(self.0.execute("DELETE FROM versions WHERE owner=?1 AND id NOT IN (SELECT id FROM versions WHERE owner=?1 ORDER BY id DESC LIMIT ?2)",params![s.id,prefs.retention as i64]))?;
            }
        }
        s.updated = time;
        if old_slots != p.slots {
            self.project(p)?;
        }
        sql(self.0.execute("INSERT INTO saves VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,details=excluded.details",params![s.id,s.project,s.slot,s.kind,s.created,s.updated,s.restored,s.deleted,seal(&s.details)?]))?;
        if rewrite_items {
            sql(self.0.execute("DELETE FROM items WHERE owner=?", [&s.id]))?;
            for (idx, i) in s.items.iter().enumerate() {
                sql(self.0.execute(
                    "INSERT INTO items VALUES(?,?,?)",
                    params![s.id, idx as i64, seal(i)?],
                ))?;
            }
        }
        self.index(&s)?;
        self.event(&s.id, action)?;
        if s.kind != "manual" && action == "Created" {
            let mut total = 0;
            let mut count = 0;
            let mut st=sql(self.0.prepare("SELECT id,length(details)+coalesce((SELECT sum(length(data)) FROM items WHERE owner=saves.id),0) FROM saves WHERE project=? AND kind=? AND deleted=0 ORDER BY created DESC,rowid DESC"))?;
            let rows = sql(sql(st.query_map(params![s.project, s.kind], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)? as usize))
            }))?
            .collect::<rusqlite::Result<Vec<_>>>())?;
            for (k, size) in rows {
                if k == s.id && s.details.protected || self.entry_protected(&k)? {
                    continue;
                }
                total += size;
                count += 1;
                if count > prefs.retention || (count > 1 && total > prefs.budget * 1024 * 1024) {
                    sql(self.0.execute("DELETE FROM saves WHERE id=?", [k]))?;
                }
            }
        }
        Ok(s.id)
    }
    pub fn status(&self, k: &str, op: &str) -> Res<()> {
        self.status_checked(k, op, None)
    }
    pub fn status_checked(&self, k: &str, op: &str, rev: Option<i64>) -> Res<()> {
        let tx = self.writer()?;
        self.change_status(k, op, rev, None)?;
        sql(tx.commit())
    }
    pub fn bulk(&self, op: &str, targets: &[(String, i64, i64)]) -> Res<Vec<(String, i64, i64)>> {
        check(
            matches!(op, "Trash" | "Purge" | "Recover") && (1..=100000).contains(&targets.len()),
            "Invalid selection",
        )?;
        let tx = self.writer()?;
        let mut changes = Vec::new();
        for (key, revision, deleted) in targets {
            self.change_status(key, op, Some(*revision), Some(*deleted))?;
            if op == "Trash" {
                changes.push(sql(self.0.query_row(
                    "SELECT id,updated,deleted FROM saves WHERE id=?",
                    [key],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                ))?);
            }
        }
        if op == "Purge" {
            self.migrate_pins()?;
        }
        sql(tx.commit())?;
        Ok(changes)
    }
    fn change_status(&self, k: &str, op: &str, rev: Option<i64>, deleted: Option<i64>) -> Res<()> {
        let mut s = self.save(k)?;
        check(deleted.is_none_or(|d| d == s.deleted), "Refresh library")?;
        let stamp = now().max(s.updated.saturating_add(1));
        check(rev.is_none_or(|n| n == s.updated), "Refresh library")?;
        let mut p = self.find(&s.project)?;
        let old_slots = p.slots;
        match op {
            "Purge" if s.deleted > 0 && !s.details.protected => {
                sql(self
                    .0
                    .execute("DELETE FROM saves WHERE id=? AND deleted>0", [k]))?;
                return Ok(());
            }
            "Trash" if !s.details.protected && s.deleted == 0 => {
                sql(self.0.execute(
                    "UPDATE saves SET deleted=?, updated=? WHERE id=?",
                    params![stamp, stamp, k],
                ))?;
            }
            "Recover" if s.deleted != 0 => {
                let slot = if s.kind == "manual" {
                    if s.slot>0 && !sql(self.0.query_row("SELECT EXISTS(SELECT 1 FROM saves WHERE project=? AND slot=? AND deleted=0)",params![s.project,s.slot],|r|r.get::<_,bool>(0)))?{s.slot}else{self.free(&mut p)?}
                } else {
                    0
                };
                sql(self.0.execute(
                    "UPDATE saves SET deleted=0,slot=?,updated=? WHERE id=?",
                    params![slot, stamp, k],
                ))?;
            }
            "Restored" if s.deleted == 0 => {
                sql(self
                    .0
                    .execute("UPDATE saves SET restored=? WHERE id=?", params![now(), k]))?;
            }
            _ => return Err("Action unavailable for this checkpoint".into()),
        }
        if old_slots != p.slots {
            self.project(p)?;
        }
        if op != "Restored" {
            s.updated = stamp;
            if op == "Recover" {
                s = self.raw_save(k)?;
            }
            self.index(&s)?;
        }
        self.event(k, op)
    }
}
fn equivalent(a: &[Item], b: &[Item]) -> bool {
    fn stable(items: &[Item]) -> Vec<String> {
        let mut fixed = Vec::new();
        let mut ordered = Vec::new();
        for i in items {
            let mut i = i.clone();
            i.icon.clear();
            let serial = serde_json::to_string(&i).unwrap_or_default();
            if matches!(i.kind.as_str(), "tab" | "code") {
                ordered.push(serial)
            } else {
                fixed.push(serial)
            }
        }
        fixed.sort();
        fixed.extend(ordered);
        fixed
    }
    stable(a) == stable(b)
}
