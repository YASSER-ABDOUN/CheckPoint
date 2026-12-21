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
pub fn clean_url(raw: &str) -> Option<String> {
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
    u.set_query(None);
    u.set_fragment(None);
    let lower = u.as_str().to_lowercase();
    if [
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
        "%",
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
                && valid(&self.path, 32767)
                && valid(&self.key, 128)
                && valid(&self.group, 256)
                && self.icon.len() < 65536
                && self.layout.as_ref().is_none_or(|l| valid(&l.monitor, 128)),
            "Unsupported workspace item",
        )?;
        if self.kind == "tab" {
            check(
                clean_url(&self.path).as_deref() == Some(self.path.as_str()),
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
    pub auto: u32,
    pub skip: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Prefs {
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
            onboarded: false,
            theme: "system".into(),
            lang: "en".into(),
            accent: "#8476fa".into(),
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
        !self.skip.contains(&item.kind)
            && !p.skip.contains(&item.kind)
            && !self
                .exclude
                .iter()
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
    pub bytes: u64,
}
