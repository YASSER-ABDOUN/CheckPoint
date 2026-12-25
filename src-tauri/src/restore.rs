use crate::model::*;
use serde::Serialize;
#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
pub enum Status {
    LaunchRequested,
    #[cfg(windows)]
    ProcessStarted,
    #[cfg(windows)]
    WindowDetected,
    WindowReused,
    PositionConfirmed,
    PositionApproximate,
    #[cfg(windows)]
    Confirmed,
    PartiallyRestored,
    Failed,
    Cancelled,
    Unsupported,
}
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    pub status: Status,
    pub code: &'static str,
    pub msg: String,
    pub method: String,
    pub native_error: Option<String>,
    pub actions: Vec<&'static str>,
    pub resource: String,
    pub attempt: u32,
    pub timestamp: i64,
    pub elapsed: u64,
}
impl Outcome {
    pub fn new(status: Status, msg: &str) -> Self {
        use Status::*;
        let (code, actions) = match status {
            Failed => ("CP-203", vec!["Retry failed", "Locate"]),
            Cancelled => ("CP-206", vec!["Resume cancelled"]),
            Unsupported => ("CP-207", vec!["Skip"]),
            PartiallyRestored => ("CP-205", vec!["Retry unconfirmed"]),
            #[cfg(windows)]
            ProcessStarted => ("CP-204", vec!["Retry unconfirmed"]),
            LaunchRequested => ("CP-204", vec!["Retry unconfirmed"]),
            _ => ("", vec![]),
        };
        Self {
            status,
            code,
            msg: msg.into(),
            method: String::new(),
            native_error: None,
            actions,
            resource: String::new(),
            attempt: 0,
            timestamp: now(),
            elapsed: 0,
        }
    }
    pub fn failure(e: String) -> Self {
        if e == "Unsupported" {
            return Self::new(Status::Unsupported, "Unsupported");
        }
        if e == "Cancelled" {
            return Self::new(Status::Cancelled, "Cancelled");
        }
        let mut v = Self::new(Status::Failed, "Failed");
        v.native_error = Some(e);
        v
    }
    pub fn via(mut self, method: &str) -> Self {
        self.method = method.into();
        self
    }
    pub fn identify(mut self, s: &Save, index: usize, attempt: u32, elapsed: u64) -> Self {
        self.resource = format!("{}:{}:{}", s.id, s.updated, index);
        self.attempt = attempt;
        self.elapsed = elapsed;
        self
    }
}
pub fn distance(saved: Option<&Layout>, actual: &Layout) -> u64 {
    saved.map_or(0, |l| {
        u64::from(l.monitor != actual.monitor) * 1_000_000
            + u64::from(l.state != actual.state) * 10_000
            + [
                l.x.abs_diff(actual.x),
                l.y.abs_diff(actual.y),
                l.w.abs_diff(actual.w),
                l.h.abs_diff(actual.h),
            ]
            .into_iter()
            .map(u64::from)
            .sum::<u64>()
    })
}
