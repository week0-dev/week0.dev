const enabled =
  typeof localStorage !== "undefined" &&
  localStorage.getItem("replay:trace") === "1";

export const replayTrace: (...args: unknown[]) => void = enabled
  ? console.log.bind(console, "[replay]")
  : () => {};
