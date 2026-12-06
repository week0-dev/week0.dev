class Main {
  public static void main(String[] args) throws InterruptedException {
    System.out.println("Drive to point!");

    double targetPosition = 1000;
    double position = 50;

    double velocity = 5;

    while (true) {
      double error = targetPosition - position;

      // here's a task, compare error to 0, should it be error > 0 or error < 0
      if (position < targetPosition) {
        System.out.println("I'm at " + position + ", only " + error + " left to go");

        position += velocity;
      } else {
        System.out.println("I've gone past my target position, all done!");

        break;
      }

      Thread.sleep(10);
    }
  }
}
