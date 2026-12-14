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
			for (int indexY = 0; indexY < FIELD_HEIGHT_WITH_PADDING; indexY++) {
				String row = "";

				for (int indexX = 0; indexX < FIELD_WIDTH_WITH_PADDING; indexX++) {
					Boolean isLeftEdge = indexX == 0;
					Boolean isRightEdge = indexX == FIELD_WIDTH_WITH_PADDING - 1;
					Boolean isTopEdge = indexY == 0;
					Boolean isBottomEdge = indexY == FIELD_WIDTH_WITH_PADDING - 1;

					Boolean isTopLeftCorner = isTopEdge && isLeftEdge;
					Boolean isTopRightCorner = isTopEdge && isRightEdge;
					Boolean isBottomLeftCorner = isBottomEdge && isLeftEdge;
					Boolean isBottomRightCorner = isBottomEdge && isRightEdge;

					if (indexX == robotX && indexY == robotY) {
						row += "R";
					} else if (isLeftEdge || isRightEdge) {
						row += "|";
					} else if (isTopEdge || isBottomEdge) {
						row += "-";
					} else if (
					// at the end demonstrate this moving to be above the edge
					isTopLeftCorner || isTopRightCorner || isBottomLeftCorner || isBottomRightCorner) {
						row += "+";
					} else {
						row += " ";
					}
				}

				System.out.println(row);
			}

			System.out.println("");
			System.out.println("");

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
		}
	}
}
