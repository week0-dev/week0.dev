class Main {
	public static int FIELD_HEIGHT = 8;
	public static int FIELD_WIDTH = 8;

	public static void main(String[] args) {
		int robotX = 5;
		int robotY = 3;

		Scanner scanner = new Scanner(System.in);

		while (true) {
			String input = scanner.scanLine();

			if (input == "up") {
				robotY--;
			} else if (input == "left") {
				robotX--;
			} else if (input == "right") {
				robotX++;
			} else if (input == "down") {
				robotY++;
			}

			for (int indexY = 0; indexY < FIELD_HEIGHT; indexY++) {
				String row = "";

				for (int indexX = 0; indexX < FIELD_WIDTH; indexX++) {
					if (indexX == robotX && indexY == robotY) {
						row += "R";
					} else {
						row += ".";
					}
				}

				System.out.println(row);
			}
		}
	}
}
