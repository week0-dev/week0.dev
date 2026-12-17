// Canonical workload corpus. Sources inlined so this module has zero I/O
// - callers in browser-mode vitest can import it without Vite needing to
// resolve the .java files from disk.

import type { Workload } from "./harness";

const HELLO = `class Main {
  public static void main(String[] args) {
    System.out.println("Hello, robot!");
  }
}
`;

const LOOPS = `class Main {
  public static void main(String[] args) {
    long sum = 0;
    for (int i = 0; i < 100_000; i++) {
      sum += (long) i * 3;
    }
    System.out.println("sum=" + sum);
  }
}
`;

const CLASSLOADER = `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Main {
  public static void main(String[] args) {
    List<String> xs = new ArrayList<>();
    Map<String, Integer> counts = new HashMap<>();
    for (int i = 0; i < 50; i++) {
      String s = "item-" + (i % 7);
      xs.add(s);
      counts.merge(s, 1, Integer::sum);
    }
    System.out.println("size=" + xs.size());
    System.out.println("distinct=" + counts.size());
  }
}
`;

export const WORKLOADS: Workload[] = [
  {
    name: "hello",
    files: { "Main.java": HELLO },
    activeFile: "Main.java",
  },
  {
    name: "loops",
    files: { "Main.java": LOOPS },
    activeFile: "Main.java",
  },
  {
    name: "classloader",
    files: { "Main.java": CLASSLOADER },
    activeFile: "Main.java",
  },
];
