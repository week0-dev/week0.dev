import java.util.Scanner;

class Main {
	public static int PADDING = 1;

	public static int FIELD_HEIGHT = 8;
	public static int FIELD_HEIGHT_WITH_PADDING = FIELD_HEIGHT + PADDING * 2;

	public static int FIELD_WIDTH = 8;
	public static int FIELD_WIDTH_WITH_PADDING = FIELD_WIDTH + PADDING * 2;

	public static void main(String[] args) {
		int robotX = 5;
		int robotY = 3;

		Scanner scanner = new Scanner(System.in);

		while (true) {
			String input = scanner.nextLine();

			if (input.equals("up")) {
				robotY--;
			} else if (input.equals("left")) {
				robotX--;
			} else if (input.equals("right")) {
				robotX++;
			} else if (input.equals("down")) {
				robotY++;
			} else {
				break;
			}

			for (int indexY = 0; indexY < FIELD_HEIGHT_WITH_PADDING; indexY++) {
				String row = "";

				for (int indexX = 0; indexX < FIELD_WIDTH_WITH_PADDING; indexX++) {
					if (indexX == robotX && indexY == robotY) {
						row += "R";
					} else if ((indexX == 0) || indexX == FIELD_WIDTH_WITH_PADDING - 1) {
						row += "|";
					} else if ((indexY == 0) || indexY == FIELD_WIDTH_WITH_PADDING - 1) {
						row += "-";
					} else {
						row += ".";
					}
				}

				System.out.println(row);
			}

			System.out.println("");
			System.out.println("");
		}
	}
}
