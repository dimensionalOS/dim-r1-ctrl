//! viser's manipulation workflow for the arm mode's 3D view, the backend's part: the target and the plan every open page
//! shows (the pages call the planner, dimos's ManipulationModule, themselves: frontend/src/core/planner.ts), and
//! dim-controller's hook in the blueprint's process, for what the planner's RPCs don't give. A new target, plan or
//! preview reaches every open page as an event.
use std::sync::{Arc, Mutex};
use std::time::Duration;

use anyhow::{anyhow, bail, Result};
use serde_json::{json, Value};

use zenoh::query::QueryTarget;

use crate::recorder;

/// dim-controller's hook in the blueprint's own process (server/python/dim_controller_hook): what the RPCs don't give
/// (the robot model, obstacle shapes, grasp proposals, viser's target check and Cartesian plan), when it is installed.
pub const HOOK: &str = "dim_controller/hook";
const HOOK_TIMEOUT: Duration = Duration::from_secs(2);

pub struct Manipulation {
    recorder: Arc<recorder::State>,
    /// the last plan a page made: its id (what Execute runs) and the trajectory the pages preview
    plan: Mutex<Option<Value>>,
    /// the target the pages show as the ghost arm: {group, mode, joints?, pose?}
    target: Mutex<Option<Value>>,
}

impl Manipulation {
    pub fn new(recorder: Arc<recorder::State>) -> Self {
        Manipulation { recorder, plan: Mutex::new(None), target: Mutex::new(None) }
    }

    /// Ask the hook `name` (JSON in, JSON out). Err when no hook answers (not installed, or dimos changed under it).
    pub async fn hook(&self, name: &str, request: &Value, timeout: Duration) -> Result<Value> {
        let session = self.recorder.session().await?;
        let mut query = session.get(format!("{HOOK}/{name}")).timeout(timeout);
        if !request.is_null() {
            query = query.payload(serde_json::to_vec(request)?);
        }
        let replies = query.target(QueryTarget::All).await.map_err(|error| anyhow!("zenoh: {error}"))?;
        let answer: Value = match first_answer(&replies).await {
            Some(Ok(bytes)) => serde_json::from_slice(&bytes)?,
            Some(Err(bytes)) => bail!("hook {name}: {}", String::from_utf8_lossy(&bytes)),
            None => bail!("no dim-controller hook in the blueprint's process (install it: api/manipulation/hook/install, then restart the blueprint)"),
        };
        if answer["ok"] == true {
            Ok(answer["result"].clone())
        } else {
            bail!("hook {name}: {}", answer["error"].as_str().unwrap_or("failed"))
        }
    }

    /// The target and plan the pages share, and the hook's info (null without one).
    pub async fn status(&self) -> Value {
        let hook = self.hook("info", &Value::Null, HOOK_TIMEOUT).await;
        json!({ "hook": hook.ok(), "target": self.target(), "plan": self.plan() })
    }

    pub fn set_target(&self, target: Option<Value>) {
        *self.target.lock().unwrap() = target;
    }

    pub fn target(&self) -> Option<Value> {
        self.target.lock().unwrap().clone()
    }

    pub fn set_plan(&self, plan: Option<Value>) {
        *self.plan.lock().unwrap() = plan;
    }

    pub fn plan(&self) -> Option<Value> {
        self.plan.lock().unwrap().clone()
    }
}

/// The first reply with data among every queryable's (Ok: a sample's payload, Err: an error's), None when all were
/// empty. Queries go to every matching queryable (QueryTarget::All): a zenoh peer that routes (another Desktop app's)
/// can keep advertising a restarted blueprint's queryables and answer a query routed to it alone with nothing.
async fn first_answer(replies: &zenoh::handlers::FifoChannelHandler<zenoh::query::Reply>) -> Option<std::result::Result<Vec<u8>, Vec<u8>>> {
    let mut error = None;
    while let Ok(reply) = replies.recv_async().await {
        match reply.result() {
            Ok(sample) => return Some(Ok(sample.payload().to_bytes().to_vec())),
            Err(failure) => error = Some(Err(failure.payload().to_bytes().to_vec())),
        }
    }
    error
}

/// A target as the server keeps it, viser's panel state: `{groups: [id], joints?: {name: rad}, poses?: {group:
/// {position, orientation, frame}}, source: joints | cartesian (what was edited last), preset?}`. The older
/// one-group shape (`{mode, group, joints | pose}`) is read too.
pub fn normalize_target(body: &Value) -> Option<Value> {
    let groups = match &body["groups"] {
        Value::Array(groups) if !groups.is_empty() => Value::Array(groups.clone()),
        _ => json!([body["group"].as_str().unwrap_or("manipulator")]),
    };
    let mut poses = body["poses"].as_object().cloned().unwrap_or_default();
    if body["pose"].is_object() {
        poses.insert(groups[0].as_str().unwrap_or("manipulator").to_string(), body["pose"].clone());
    }
    let joints = body["joints"].as_object().cloned().unwrap_or_default();
    if joints.is_empty() && poses.is_empty() {
        return None;
    }
    let source = match body["source"].as_str() {
        Some(source) => source,
        None if body["mode"] == "cartesian" || joints.is_empty() => "cartesian",
        None => "joints",
    };
    let mut target = json!({ "groups": groups, "joints": joints, "poses": poses, "source": source });
    if let Some(preset) = body["preset"].as_str() {
        target["preset"] = json!(preset);
    }
    Some(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_old_and_multi_group_targets() {
        // the older one-group body: a pose is the group's, and the edit was cartesian
        let old = normalize_target(&json!({ "mode": "cartesian", "group": "arm", "pose": { "position": [0.1, 0.2, 0.3], "orientation": [0, 0, 0, 1] } })).unwrap();
        assert_eq!(old["groups"], json!(["arm"]));
        assert_eq!(old["poses"]["arm"]["position"], json!([0.1, 0.2, 0.3]));
        assert_eq!(old["source"], "cartesian");
        let joints = normalize_target(&json!({ "mode": "joint", "joints": { "joint1": 0.5 } })).unwrap();
        assert_eq!(joints["groups"], json!(["manipulator"]));
        assert_eq!(joints["source"], "joints");
        // viser's shape: several groups, joints for all, a pose per group with a tip
        let both = normalize_target(&json!({ "groups": ["left", "right"], "joints": { "l1": 0.1, "r1": 0.2 }, "poses": { "left": {}, "right": {} }, "source": "cartesian", "preset": "home" })).unwrap();
        assert_eq!(both["groups"], json!(["left", "right"]));
        assert_eq!(both["source"], "cartesian");
        assert_eq!(both["preset"], "home");
        assert!(normalize_target(&json!({ "groups": ["left"] })).is_none());
    }
}
