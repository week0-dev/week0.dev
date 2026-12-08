class Main {

    public static void main(String[] args) {
    	int fieldHeight = 8;
    	int fieldWidth = 8;

    	int robotX = 5;
    	int robotY = 3;

    	for (int indexY = 0; indexY < fieldHeight; indexY++) {
        	String row = "";

        	for (int indexX = 0; indexX < fieldWidth; indexX++) {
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
