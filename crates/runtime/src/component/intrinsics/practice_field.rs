use std::sync::{Arc, Mutex};

use ristretto_classloader::Value;
use ristretto_vm::{IntrinsicMethod, Parameters, Result, Thread};

use crate::component::practice_field as channel;

const SPAWN_ROBOT_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.spawn_robot(III)I";
const GET_ROBOT_COUNT_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.get_robot_count()I";
const MOVE_ROBOT_FORWARD_SIGNATURE: &str =
    "dev/week0/practice/intrinsics/PracticeFieldInteractionIntrinsics.move_robot_forward(I)I";

#[derive(Clone, Copy)]
struct RobotRecord {
    id: u32,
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
            // 5 feels like a good starting point, doubt any
            // actual assignment will go past that and will resize if needed
            robots: Vec::with_capacity(5),
            next_id: 0,
        }
    }
}

static FIELD: Mutex<FieldState> = Mutex::new(FieldState::empty());

pub(crate) fn practice_field_reset() {
    if let Ok(mut guard) = FIELD.lock() {
        *guard = FieldState::empty();
    }
}

fn spawn_robot(_thread: Arc<Thread>, mut parameters: Parameters) -> Result<Option<Value>> {
    let pos_y = parameters.pop_int()?;
    let pos_x = parameters.pop_int()?;
    let robot_type = parameters.pop_int()?;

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

pub(crate) fn practice_field_intrinsic_entries() -> Vec<(&'static str, IntrinsicMethod)> {
    vec![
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
