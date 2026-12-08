import java.util.Scanner;

class Main {
    public static int FIELD_HEIGHT = 8;
    public static int FIELD_HEIGHT_WITH_PADDING = FIELD_HEIGHT + 2;

    public static int FIELD_WIDTH = 8;
    public static int FIELD_WIDTH_WITH_PADDING = FIELD_WIDTH + 2;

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

        	for (int indexY = 0; indexY < FIELD_HEIGHT_WITH_PADDING; indexY++) {
        		String row = "";

        		for (int indexX = 0; indexX < FIELD_WIDTH_WITH_PADDING; indexX++) {
            		if (indexX == robotX && indexY == robotY) {
            			row += "R";
            		} else if (indexX == 0 && indexY == 0
            			|| indexX == FIELD_WIDTH_WITH_PADDING - 1
            				&& indexY == FIELD_HEIGHT_WITH_PADDING - 1 || indexX == 0
             				&& indexY == FIELD_HEIGHT_WITH_PADDING - 1
                 || indexX == FIELD_WIDTH_WITH_PADDING - 1
              				&& indexY == 0) {
            			row += "+";
            		} else {
            			row += ".";
            		}
        		}

        		System.out.println(row);
        	}
    	}
    }
}
