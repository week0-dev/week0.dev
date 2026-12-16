//! Intentional intrinsics for the `dev.week0.practice` Java package —
//! the Rust-side simulator surface that student code reaches via
//! `native` methods on `dev.week0.practice.Robot` and
//! `dev.week0.practice.intrinsics.PracticeFieldInteractionIntrinsics`.
//!
//! Each intrinsic is bound to `ConfigurationBuilder::intrinsic(...)`
//! in `component::run_classes_async` via `entries()`. Mutations also
//! fire typed events on the `learnrobotics:runtime/practice-field`
//! WIT channel, which the JS worker forwards to the main thread.
//!
//! State is held in a module-level `Mutex<FieldState>` with a const
//! empty initialiser (no `OnceLock` / `LazyLock` — those risk leaking
//! state across lesson switches if a wasm instance is ever reused).
//! `reset()` is called at the top of every `run` dispatch so each
//! lesson/run observes a fresh field.

use std::sync::{Arc, Mutex};

use ristretto_classloader::Value;
use ristretto_vm::{IntrinsicMethod, Parameters, Result, Thread};

use crate::component::practice_field as channel;

/// JVM descriptor for `public static native int probe()` on
/// `dev.week0.practice.Robot`. Returns `42` — baseline end-to-end
/// dispatch demonstration.
pub(crate) const PROBE_SIGNATURE: &str = "dev/week0/practice/Robot.probe()I";
const SPAWN_ROBOT_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.spawn_robot(III)I";
const GET_ROBOT_COUNT_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.get_robot_count()I";
const MOVE_ROBOT_FORWARD_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.move_robot_forward(I)I";

#[derive(Clone, Copy)]
struct RobotRecord {
    id: u32,
    // Held for state completeness; Rust only needs it at spawn time
    // (emitted directly on the WIT channel), but keeping it in the
    // record keeps the shape mirror-able if we later surface a
    // bulk-state query.
    #[allow(dead_code)]
    kind: u8,
    x: f32,
    y: f32,
    heading: f32,
}

struct FieldState {
    robots: Vec<RobotRecord>,
    next_id: u32,
}

impl FieldState {
    const fn empty() -> Self {
        Self {
            robots: Vec::new(),
            next_id: 0,
        }
    }
}

static FIELD: Mutex<FieldState> = Mutex::new(FieldState::empty());

/// Clear the field. Called at the top of every `run` so the next
/// lesson boots on a fresh field even if the wasm instance is reused.
pub(crate) fn reset() {
    if let Ok(mut guard) = FIELD.lock() {
        *guard = FieldState::empty();
    }
}

fn probe(_thread: Arc<Thread>, _parameters: Parameters) -> Result<Option<Value>> {
    Ok(Some(Value::Int(42)))
}

fn spawn_robot(_thread: Arc<Thread>, mut parameters: Parameters) -> Result<Option<Value>> {
    // Stack order: last push is on top. Java call is
    // `spawn_robot(robot_type, pos_x, pos_y)` so y is popped first.
    let pos_y = parameters.pop_int()?;
    let pos_x = parameters.pop_int()?;
    let robot_type = parameters.pop_int()?;

    // Narrow the robot-type to u8 for the WIT channel. Values outside
    // 0..=255 would signal a client-side bug; truncate rather than
    // fail the intrinsic — Java has no way to recover.
    let kind = (robot_type as u32 & 0xff) as u8;
    let x = pos_x as f32;
    let y = pos_y as f32;

    let id = {
        let mut guard = FIELD.lock().expect("practice-field FIELD poisoned");
        let id = guard.next_id;
        guard.next_id = guard.next_id.wrapping_add(1);
        guard.robots.push(RobotRecord {
            id,
            kind,
            x,
            y,
            heading: 0.0,
        });
        id
    };

    channel::robot_spawned(id, kind, x, y);

    Ok(Some(Value::Int(id as i32)))
}

fn get_robot_count(_thread: Arc<Thread>, _parameters: Parameters) -> Result<Option<Value>> {
    let count = FIELD
        .lock()
        .expect("practice-field FIELD poisoned")
        .robots
        .len();
    Ok(Some(Value::Int(count as i32)))
}

fn move_robot_forward(_thread: Arc<Thread>, mut parameters: Parameters) -> Result<Option<Value>> {
    let robot_id = parameters.pop_int()? as u32;

    let mutation = {
        let mut guard = FIELD.lock().expect("practice-field FIELD poisoned");
        guard.robots.iter_mut().find(|r| r.id == robot_id).map(|r| {
            r.x += r.heading.cos();
            r.y += r.heading.sin();
            (r.x, r.y, r.heading)
        })
    };

    match mutation {
        Some((x, y, heading)) => {
            channel::robot_moved(robot_id, x, y, heading);
            Ok(Some(Value::Int(0)))
        }
        None => Ok(Some(Value::Int(-1))),
    }
}

/// All intrinsics this module contributes, ready to hand to
/// `ConfigurationBuilder::intrinsic(...)`.
pub(crate) fn entries() -> Vec<(&'static str, IntrinsicMethod)> {
    vec![
        (PROBE_SIGNATURE, IntrinsicMethod::Sync(probe)),
        (SPAWN_ROBOT_SIGNATURE, IntrinsicMethod::Sync(spawn_robot)),
        (
            GET_ROBOT_COUNT_SIGNATURE,
            IntrinsicMethod::Sync(get_robot_count),
        ),
        (
            MOVE_ROBOT_FORWARD_SIGNATURE,
            IntrinsicMethod::Sync(move_robot_forward),
        ),
    ]
}
