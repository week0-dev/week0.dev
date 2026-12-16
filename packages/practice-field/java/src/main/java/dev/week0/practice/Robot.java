package dev.week0.practice;

import dev.week0.practice.intrinsics.PracticeFieldInteractionIntrinsics;

class PushingRobot {
    private int robot_id;

    public PushingRobot() {
        robot_id = PracticeFieldInteractionIntrinsics.spawn_robot(RobotType.Pusher.type(), 0, 0);
    }

    public void moveForward() {
        PracticeFieldInteractionIntrinsics.move_robot_forward(robot_id);
    }
}
