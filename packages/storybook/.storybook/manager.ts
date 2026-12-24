import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";

const week0Dark = create({
  base: "dark",
  brandTitle: "week0.dev",
  brandUrl: "https://week0.dev",

  colorPrimary: "#58a6ff",
  colorSecondary: "#58a6ff",

  appBg: "#121212",
  appContentBg: "#121212",
  appHoverBg: "#30332e",
  appPreviewBg: "#121212",
  appBorderColor: "#3a3d38",
  appBorderRadius: 4,

  textColor: "#fffbfc",
  textInverseColor: "#121212",
  textMutedColor: "#bab6b7",

  barTextColor: "#bab6b7",
  barHoverColor: "#fffbfc",
  barSelectedColor: "#58a6ff",
  barBg: "#121212",

  buttonBg: "#30332e",
  buttonBorder: "#3a3d38",
  booleanBg: "#30332e",
  booleanSelectedBg: "#58a6ff",

  inputBg: "#1a1a1a",
  inputBorder: "#3a3d38",
  inputTextColor: "#fffbfc",
  inputBorderRadius: 4,
});

addons.setConfig({ theme: week0Dark });
