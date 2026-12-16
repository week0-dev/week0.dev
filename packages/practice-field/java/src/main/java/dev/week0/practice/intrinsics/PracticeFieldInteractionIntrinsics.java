package dev.week0.practice.intrinsics;

// all of these have matching in
public class PracticeFieldInteractionIntrinsics {
    /*
     * @return robot id
     */
    public static native int spawn_robot(int robot_type, int pos_x, int pos_y);

    /*
     * gets count of robots spawned
     */
    public static native int get_robot_count();

    public static native int move_robot_forward(int robot_id);
}
