class Main {
  public static void main(String[] args) {
    System.out.println("-------------------------------------------------");
    System.out.println("| Ratio | Diameter | Speed (rpm) | Speed (in/s) |");
    System.out.println("-------------------------------------------------");

    for (int gear_ratio_input = 1; gear_ratio_input < 8; gear_ratio_input++) {
      double motor_rpm = 5000;
      double gear_ratio = gear_ratio_input / 1;
      double diameter_in = 3.0;

      double motor_rpm_after_gear_ratio = motor_rpm * gear_ratio;
      double wheel_circumference_inch = Math.pow(Math.PI * (diameter_in / 2), 2);

      double wheel_inch_per_min = motor_rpm_after_gear_ratio * wheel_circumference_inch;
      double wheel_inch_per_second = wheel_inch_per_min / 60;

      System.out.printf(
          "| %3d:1 | %5.0f in | %7.0f rpm | %7.0f in/s | \n",
          gear_ratio_input, diameter_in, motor_rpm_after_gear_ratio, wheel_inch_per_second);
    }

    System.out.println("-------------------------------------------------");
  }
}
