import { createJSXDecorator } from "storybook-solidjs-vite";
import { UserDataProvider, type SessionSummary } from "@week0/db";
import {
  EnvironmentProvider,
  type Environment,
} from "~/lib/client/environment-context";
import adaPfp from "./assets/AdaLovelacePfp.jpg";

export function withSession(session: SessionSummary) {
  return createJSXDecorator((Story) => (
    <UserDataProvider session={() => session}>
      <Story />
    </UserDataProvider>
  ));
}

export function withEnvironment(environment: Environment | undefined) {
  return createJSXDecorator((Story) => (
    <EnvironmentProvider environment={() => environment}>
      <Story />
    </EnvironmentProvider>
  ));
}

export const signedInSession: SessionSummary = {
  userId: "user_demo",
  name: "Ada Lovelace",
  image: adaPfp,
  isAnonymous: false,
  isAdmin: false,
  userCreatedAt: Date.UTC(2026, 0, 1),
  userLastInteractionDebouncedAt: Date.UTC(2026, 0, 1),
  userDeletionAt: null,
  themeKind: "light",
  systemPrompt: null,
  codeSystemPrompt: null,
  tabSize: null,
  showMarkdownCopy: null,
  favoriteLightTheme: null,
  favoriteDarkTheme: null,
  hideTopbarInFullscreen: null,
  showHiddenCodeSections: null,
  showAdvanced: null,
  showContributing: null,
  termsAcceptedAt: null,
};

export const signedInAdminSession: SessionSummary = {
  ...signedInSession!,
  userId: "user_admin",
  name: "Kennan Hunter",
  isAdmin: true,
};

export const anonymousSession: SessionSummary = {
  userId: "user_anon",
  name: "Guest",
  image: null,
  isAnonymous: true,
  isAdmin: false,
  userCreatedAt: Date.UTC(2026, 0, 1),
  userLastInteractionDebouncedAt: Date.UTC(2026, 0, 1),
  userDeletionAt: Date.UTC(2026, 1, 1),
  themeKind: null,
  systemPrompt: null,
  codeSystemPrompt: null,
  tabSize: null,
  showMarkdownCopy: null,
  favoriteLightTheme: null,
  favoriteDarkTheme: null,
  hideTopbarInFullscreen: null,
  showHiddenCodeSections: null,
  showAdvanced: null,
  showContributing: null,
  termsAcceptedAt: null,
};
