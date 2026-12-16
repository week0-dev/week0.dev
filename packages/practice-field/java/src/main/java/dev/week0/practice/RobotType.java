package dev.week0.practice;

public enum RobotType {
    Pusher(0),
    Arm(1);

    private final int type;

    private RobotType(final int type) { this.type = type; }

    public int type() {
        return this.type;
    }
}
