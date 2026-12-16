// The thin header row every card shares: `week0.dev` wordmark on the
// left, "a free narrated guide to FIRST® programming" tagline on the
// right. No per-card props — its content is a site-level constant.

import { el, type SatoriNode } from "../satori-node";
import { COLORS, FONT_FAMILIES, TYPE } from "../theme";

function logoLockup(): SatoriNode {
  // Logo is monospaced to match the wordmark used elsewhere on the
  // site (TopBar, LandingUnderDevelopment). The prose font is sans;
  // the lockup is deliberately Fira Code.
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "baseline",
      fontFamily: FONT_FAMILIES.mono,
      fontSize: TYPE.logoSize,
      fontWeight: 700,
    },
    [
      el("span", { display: "flex", color: COLORS.logoBlue }, "week"),
      el("span", { display: "flex", color: COLORS.logoRed }, "0"),
      el("span", { display: "flex", color: COLORS.foreground }, ".dev"),
    ],
  );
}

function tagline(): SatoriNode {
  // "a free narrated guide to FIRST® programming" — FIRST italic, ®
  // raised. Satori honors verticalAlign on atomic inlines in newer
  // builds, but older versions ignore it, so we double up with a
  // translateY so the registration mark sits above the baseline
  // regardless.
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "baseline",
      fontSize: TYPE.taglineSize,
      fontWeight: 400,
      color: COLORS.foregroundMuted,
    },
    [
      el("span", { display: "flex" }, "a free narrated guide to "),
      el("span", { display: "flex", fontStyle: "italic" }, "FIRST"),
      el(
        "span",
        {
          display: "flex",
          fontSize: TYPE.taglineRegSize,
          color: COLORS.foregroundDim,
          transform: "translateY(-10px)",
        },
        "®",
      ),
      el("span", { display: "flex" }, " programming"),
    ],
  );
}

export function topRow(): SatoriNode {
  return el(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    [logoLockup(), tagline()],
  );
}
