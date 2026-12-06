class Main {
  public static void main(String[] args) {
    double motorRPM = 5000;
    double gearRatio = 1 / 1;
    double diameterInch = 3.0;

    double motorRpmAfterGearRatio = motorRPM * gearRatio;
    double wheelCircumferenceInch = Math.pow(Math.PI * (diameterInch / 2), 2);

    double wheelInchPerMin = motorRpmAfterGearRatio * wheelCircumferenceInch;

    System.out.println("Wheel speed is: " + wheelCircumferenceInch + " in/min");

    double wheelInchPerSecond = wheelInchPerMin / 60;

    System.out.println("Wheel speed is: " + wheelInchPerSecond + " in/sec");
  }
}
