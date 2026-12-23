import { createContext, useContext, type JSX } from "solid-js";
import type { Environment } from "@week0/utils/environment";

export type { Environment };

const EnvironmentContext = createContext<() => Environment | undefined>(
  () => undefined,
);

export function EnvironmentProvider(props: {
  environment: () => Environment | undefined;
  children: JSX.Element;
}): JSX.Element {
  return (
    <EnvironmentContext.Provider value={props.environment}>
      {props.children}
    </EnvironmentContext.Provider>
  );
}

export function useEnvironment(): () => Environment | undefined {
  return useContext(EnvironmentContext);
}
