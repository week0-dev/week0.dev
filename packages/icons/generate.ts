// Copies the SVG geometry of the icons this project uses from `solid-icons`
// into local source files under `src/*.tsx`. Treat the output as placeholder
// art - re-run `pnpm --filter @week0/icons generate` after editing the
// manifest below.

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "icons" });

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "src");

type Entry = { from: string; name: string };

// Icons authored in-house (e.g. drawn in Figma, or codicon traces whose
// upstream isn't in our solid-icons fork) must NOT be listed here, or
// `generate` will overwrite their bodies with the upstream art.
// Currently excluded: ArrowLeftIcon, ArrowRightIcon, PaneOpenIcon,
// PaneCloseIcon.
const ICON_MANIFEST: Entry[] = [
  { from: "ai/AiFillCheckCircle", name: "CheckCircleIcon" },
  { from: "ai/AiFillDiscord", name: "DiscordIcon" },
  { from: "ai/AiFillGithub", name: "GithubIcon" },
  { from: "ai/AiFillStar", name: "StarIcon" },
  { from: "ai/AiFillWarning", name: "WarningIcon" },
  { from: "ai/AiOutlineApartment", name: "SitemapIcon" },
  { from: "ai/AiOutlineAudio", name: "MicrophoneIcon" },
  { from: "ai/AiOutlineCaretRight", name: "CaretRightIcon" },
  { from: "ai/AiOutlineCheck", name: "CheckIcon" },
  { from: "ai/AiOutlineClose", name: "CloseIcon" },
  { from: "ai/AiOutlineCloudDownload", name: "CloudDownloadIcon" },
  { from: "ai/AiOutlineCodeSandbox", name: "CubeIcon" },
  { from: "ai/AiOutlineContainer", name: "PackageIcon" },
  { from: "ai/AiOutlineCopy", name: "CopyIcon" },
  { from: "ai/AiOutlineDatabase", name: "DatabaseIcon" },
  { from: "ai/AiOutlineDelete", name: "DeleteIcon" },
  { from: "ai/AiOutlineDown", name: "DownIcon" },
  { from: "ai/AiOutlineDownload", name: "DownloadIcon" },
  { from: "ai/AiOutlineExport", name: "ExportIcon" },
  { from: "ai/AiOutlineFileMarkdown", name: "MarkdownFileIcon" },
  { from: "ai/AiOutlineFileText", name: "TextFileIcon" },
  { from: "ai/AiOutlineFolderOpen", name: "FolderOpenIcon" },
  { from: "ai/AiOutlineFullscreenExit", name: "FullscreenExitIcon" },
  { from: "ai/AiOutlineFullscreen", name: "FullscreenIcon" },
  { from: "ai/AiOutlineInfoCircle", name: "InfoCircleIcon" },
  { from: "ai/AiOutlineLayout", name: "LayoutIcon" },
  { from: "ai/AiOutlineMenuUnfold", name: "MenuUnfoldIcon" },
  { from: "ai/AiOutlineMobile", name: "MobileIcon" },
  { from: "ai/AiOutlineMuted", name: "MutedIcon" },
  { from: "ai/AiOutlinePause", name: "PauseIcon" },
  { from: "ai/AiOutlineRead", name: "ReadIcon" },
  { from: "ai/AiOutlineReload", name: "ReloadIcon" },
  { from: "ai/AiOutlineRobot", name: "RobotIcon" },
  { from: "ai/AiOutlineSetting", name: "SettingsIcon" },
  { from: "ai/AiOutlineShareAlt", name: "ShareIcon" },
  { from: "ai/AiOutlineSound", name: "SoundIcon" },
  { from: "ai/AiOutlineTrophy", name: "TrophyIcon" },
  { from: "ai/AiOutlineUndo", name: "UndoIcon" },
  { from: "ai/AiOutlineUpload", name: "UploadIcon" },
  { from: "md/MdFillDark_mode", name: "DarkModeIcon" },
  { from: "md/MdFillLight_mode", name: "LightModeIcon" },
  { from: "md/MdFillMore_vert", name: "MoreVerticalIcon" },
  { from: "md/MdFillPalette", name: "PaletteIcon" },
  { from: "md/MdOutlineChevron_right", name: "ChevronRightIcon" },
];

const require = createRequire(import.meta.url);

function solidIconSourcePath(from: string): string {
  // `solid-icons` exports `./ai/*` → `./src/ai/*.tsx`; resolve via
  // require.resolve so we don't bake pnpm's hashed store path in.
  return require.resolve(`solid-icons/${from}`);
}

// Pull the viewBox and inner markup out of a solid-icons source file.
// The upstream format is uniform - single-quoted body, single-line attrs -
// which keeps the regex tractable.
function extract(source: string): { viewBox: string; body: string } {
  const viewBoxMatch = source.match(/viewBox:\s*"([^"]+)"/);
  const bodyMatch = source.match(/body:\s*'([\s\S]*?)',?\s*\n/);
  if (!viewBoxMatch || !bodyMatch) {
    throw new Error("could not parse icon source");
  }
  return { viewBox: viewBoxMatch[1], body: bodyMatch[1] };
}

// solid-icons vendors two upstream icon sets we pull from, each under its own
// license. Preserve the original attribution on every generated file so the
// origin is auditable even after these get replaced with custom art.
function licenseHeader(from: string): string {
  const pack = from.split("/")[0];
  if (pack === "ai") {
    return `/**
 * @license MIT
 * SVG artwork from Ant Design Icons - https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
`;
  }
  if (pack === "md") {
    return `/**
 * @license Apache-2.0
 * SVG artwork from Material Design Icons - https://github.com/google/material-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright 2014 Google LLC. Licensed under the Apache License, Version 2.0.
 */
`;
  }
  return "";
}

function template(
  name: string,
  from: string,
  viewBox: string,
  body: string,
): string {
  return `${licenseHeader(from)}import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function ${name}(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase viewBox="${viewBox}" {...props} innerHTML={${JSON.stringify(body)}} />
  );
}
`;
}

mkdirSync(srcRoot, { recursive: true });

for (const entry of ICON_MANIFEST) {
  const source = readFileSync(solidIconSourcePath(entry.from), "utf8");
  const { viewBox, body } = extract(source);
  writeFileSync(
    join(srcRoot, `${entry.name}.tsx`),
    template(entry.name, entry.from, viewBox, body),
  );
}

log.info(`Wrote ${ICON_MANIFEST.length} icons to ${srcRoot}`);
