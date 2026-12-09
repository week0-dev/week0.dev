// Types shared across all robots. Robot-specific appendage types
// (KipArm, GusPusher, …) live next to the robot's component.

export type RobotDrive =
  | { kind: "fixed" }
  | {
      kind: "swerve";
      topLeft: number;
      topRight: number;
      bottomLeft: number;
      bottomRight: number;
    };

export type RobotFace =
  | { kind: "none" }
  | { kind: "asleep" }
  | { kind: "satisfied" }
  | { kind: "looking-close"; gaze: number }
  | { kind: "looking-far"; gaze: number };

export type RobotMouth = { kind: "none" } | { kind: "smile" };

export type RobotEffect = "sleeping";
