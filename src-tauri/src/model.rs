use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};
pub type Res<T> = Result<T, String>;
pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}
pub fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
pub fn check(ok: bool, msg: &str) -> Res<()> {
    if ok {
        Ok(())
    } else {
        Err(msg.into())
    }
}
pub fn valid(s: &str, n: usize) -> bool {
    s.len() <= n && !s.contains('\0')
}
#[cfg(test)]
pub fn clean_url(raw: &str) -> Option<String> {
    sanitize_url(raw, "strict")
}
pub fn sanitize_url(raw: &str, mode: &str) -> Option<String> {
    if !valid(raw, 4096) {
        return None;
    }
    let mut u = url::Url::parse(raw).ok()?;
    if !matches!(u.scheme(), "http" | "https")
        || !u.username().is_empty()
        || u.password().is_some()
        || u.host_str().is_none()
    {
        return None;
    }
    if !matches!(mode, "balanced" | "full") {
        u.set_query(None);
        u.set_fragment(None);
    }
    if mode == "balanced" {
        let pairs: Vec<_> = u
            .query_pairs()
            .filter(|(k, _)| matches!(k.as_ref(), "q" | "page" | "lang" | "v" | "t" | "sort"))
            .map(|(a, b)| (a.into_owned(), b.into_owned()))
            .collect();
        u.set_query(None);
        if !pairs.is_empty() {
            u.query_pairs_mut().extend_pairs(pairs);
        }
        u.set_fragment(None)
    }
    if u.query_pairs().any(|(k, v)| sensitive(&k) || sensitive(&v))
        || u.fragment().is_some_and(sensitive)
    {
        return None;
    }
    let lower = u.as_str().to_lowercase();
    if u.path().contains('%')
        || [
            "login",
            "sign-in",
            "signin",
            "auth",
            "token",
            "password",
            "reset",
            "session",
            "invite",
            "callback",
            "secret",
            "verify",
            "magic-link",
            "%25",
            "/s/",
        ]
        .iter()
        .any(|s| lower.contains(s))
        || u.path().split('/').any(|x| x.len() > 36)
    {
        return None;
    }
    Some(u.into())
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Layout {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub state: i32,
    pub monitor: String,
    pub mw: i32,
    pub mh: i32,
    pub dpi: u32,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Item {
    pub browser: String,
    pub profile: String,
    pub privacy: String,
    pub kind: String,
    pub name: String,
    pub path: String,
    pub key: String,
    pub layout: Option<Layout>,
    pub group: String,
    pub pinned: bool,
    pub window: i32,
    pub line: u32,
    pub column: u32,
    pub scroll: u32,
    pub active: bool,
    pub icon: String,
}
impl Item {
    pub fn validate(&self) -> Res<()> {
        check(
            matches!(
                self.kind.as_str(),
                "app" | "folder" | "document" | "tab" | "code" | "terminal"
            ) && valid(&self.name, 1024)
                && valid(&self.profile, 64)
                && self
                    .profile
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
                && matches!(self.browser.as_str(), "" | "chrome" | "edge" | "brave")
                && matches!(self.privacy.as_str(), "" | "strict" | "balanced" | "full")
                && valid(&self.path, 32767)
                && valid(&self.key, 128)
                && valid(&self.group, 256)
                && self.icon.len() < 65536
                && self.layout.as_ref().is_none_or(|l| valid(&l.monitor, 128)),
            "Unsupported workspace item",
        )?;
        if self.kind == "tab" {
            check(
                sanitize_url(&self.path, &self.privacy).as_deref() == Some(self.path.as_str()),
                "Blocked URL",
            )?
        }
        Ok(())
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Details {
    pub name: String,
    pub description: String,
    pub notes: String,
    pub task: String,
    pub next: String,
    pub blockers: String,
    pub tags: String,
    pub favorite: bool,
    pub protected: bool,
    pub pinned: bool,
    pub git: String,
    pub shot: String,
    pub imported: bool,
}
impl Details {
    pub fn validate(&self) -> Res<()> {
        check(
            !self.name.trim().is_empty()
                && valid(&self.name, 256)
                && [
                    &self.description,
                    &self.notes,
                    &self.task,
                    &self.next,
                    &self.blockers,
                    &self.tags,
                    &self.git,
                ]
                .iter()
                .all(|s| valid(s, 32768))
                && self.shot.len() < 1_000_000,
            "Enter a name and shorten long fields",
        )
    }
}
#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Save {
    pub id: String,
    pub project: String,
    pub slot: i64,
    pub kind: String,
    pub created: i64,
    pub updated: i64,
    pub restored: i64,
    pub deleted: i64,
    pub details: Details,
    pub items: Vec<Item>,
}
#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub description: String,
    pub notes: String,
    pub path: String,
    pub tags: String,
    pub color: String,
    pub icon: String,
    pub slots: i64,
    pub archived: bool,
    pub favorite: bool,
    pub updated: i64,
    pub roots: Vec<String>,
    pub apps: Vec<String>,
    pub domains: Vec<String>,
    pub exclude: Vec<String>,
    pub scope: String,
    pub auto: u32,
    pub skip: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Prefs {
    pub privacy: bool,
    pub allow: Vec<String>,
    pub strategy: String,
    pub layout: String,
    pub timeout: u32,
    pub backup_hours: u32,
    pub backup_keep: usize,
    pub developer: bool,
    pub ai: String,
    pub model: String,
    pub history: bool,
    pub onboarded: bool,
    pub theme: String,
    pub lang: String,
    pub accent: String,
    pub compact: bool,
    pub reduced: bool,
    pub collapsed: bool,
    pub project: String,
    pub clock24: bool,
    pub tray: bool,
    pub startup: bool,
    pub global: bool,
    pub shortcuts: Vec<String>,
    pub skip: Vec<String>,
    pub exclude: Vec<String>,
    pub shots: bool,
    pub retention: usize,
    pub budget: usize,
    pub paused: bool,
    pub position: bool,
    pub reuse: bool,
    pub delay: u32,
    pub mode: usize,
    pub confirm: bool,
    pub approved: bool,
}
impl Default for Prefs {
    fn default() -> Self {
        Self {
            privacy: false,
            allow: vec![],
            strategy: "adaptive".into(),
            layout: "adapt".into(),
            timeout: 18,
            backup_hours: 0,
            backup_keep: 5,
            developer: false,
            ai: "offline".into(),
            model: "".into(),
            history: false,
            onboarded: false,
            theme: "system".into(),
            lang: "en".into(),
            accent: "#108575".into(),
            compact: false,
            reduced: false,
            collapsed: false,
            project: String::new(),
            clock24: false,
            tray: false,
            startup: false,
            global: false,
            shortcuts: [
                "Ctrl+Shift+S",
                "Ctrl+Alt+S",
                "Ctrl+Shift+R",
                "Ctrl+K",
                "Ctrl+F",
                "Ctrl+N",
            ]
            .map(String::from)
            .to_vec(),
            skip: vec!["tab".into(), "code".into()],
            exclude: vec![],
            shots: false,
            retention: 10,
            budget: 100,
            paused: false,
            position: true,
            reuse: true,
            delay: 200,
            mode: 0,
            confirm: true,
            approved: false,
        }
    }
}
impl Prefs {
    pub fn allows(&self, item: &Item, p: &Project) -> bool {
        (!self.privacy || !matches!(item.kind.as_str(), "tab" | "code"))
            && (item.kind != "app"
                || self.allow.is_empty()
                || self
                    .allow
                    .iter()
                    .any(|a| a.trim().eq_ignore_ascii_case(&item.name)))
            && !self.skip.contains(&item.kind)
            && !p.skip.contains(&item.kind)
            && !self
                .exclude
                .iter()
                .chain(&p.exclude)
                .filter(|s| !s.trim().is_empty())
                .any(|s| {
                    let s = s.trim().to_lowercase();
                    [&item.path, &item.name, &item.key]
                        .iter()
                        .any(|x| x.to_lowercase().contains(&s))
                })
    }
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Event {
    pub time: i64,
    pub target: String,
    pub action: String,
}
#[derive(Serialize)]
pub struct Library {
    pub projects: Vec<Project>,
    pub saves: Vec<Save>,
    pub prefs: Prefs,
    pub events: Vec<Event>,
    pub total: usize,
    pub occupied: Vec<(String, i64)>,
    pub bytes: u64,
}

fn sensitive(s: &str) -> bool {
    let lower = s.to_lowercase();
    [
        "pass",
        "oauth",
        "token",
        "secret",
        "credential",
        "session",
        "bearer",
        "code",
        "jwt",
        "key",
        "signature",
        "ticket",
        "saml",
        "auth",
        "%",
        "@",
    ]
    .iter()
    .any(|x| lower.contains(x))
        || s.split(|c: char| !c.is_ascii_alphanumeric())
            .any(|x| x.len() > 24)
}
impl Project {
    pub fn owns(&self, i: &Item) -> bool {
        match i.kind.as_str() {
            "app" => self
                .apps
                .iter()
                .any(|v| v.trim().eq_ignore_ascii_case(&i.name)),
            "tab" => url::Url::parse(&i.path)
                .ok()
                .and_then(|u| u.host_str().map(str::to_owned))
                .is_some_and(|host| {
                    self.domains
                        .iter()
                        .map(|s| s.trim().to_lowercase())
                        .any(|d| !d.is_empty() && (host == d || host.ends_with(&format!(".{d}"))))
                }),
            _ => std::iter::once(&self.path).chain(&self.roots).any(|r| {
                !r.trim().is_empty()
                    && std::path::Path::new(&i.path.to_lowercase())
                        .starts_with(r.trim().to_lowercase())
                    && !i.path.split(['\\', '/']).any(|p| p == "..")
            }),
        }
    }
    pub fn includes(&self, i: &Item, mode: &str) -> bool {
        match mode {
            "workspace" => true,
            "applications" => i.kind == "app" && self.owns(i),
            "custom" => false,
            _ => self.owns(i),
        }
    }
}
