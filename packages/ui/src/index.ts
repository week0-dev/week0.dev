/// <reference path="./env.d.ts" />
// @week0/ui — headless UI primitives.
//
// Rule (see CLAUDE.md): components here take data as props and return JSX.
// No context reads, no server calls, no router/auth imports. Layout wiring
// and app-specific chrome stay in web/ (or content/).

export {
  ActionsMenu,
  type ActionsMenuItem,
  type ActionsMenuProps,
} from "./ActionsMenu/ActionsMenu";
export { AutosaveIndicator } from "./AutosaveIndicator/AutosaveIndicator";
export { TabFocusIndicator } from "./TabFocusIndicator/TabFocusIndicator";
export { Code, type CodeLanguage } from "./Code/Code";
export {
  FileTree,
  type FileTreeProps,
  collectAllDirectoryKeys,
} from "./FileTree/FileTree";
export { TreeNode, type FileTreeAction } from "./FileTree/types";
export {
  generateDirectoryTree,
  flattenVisible,
  type VisibleRow,
} from "./FileTree/treeUtils";
export { getFileIconClass } from "./FileTree/fileIcons";
export { directoryListing } from "./FileTree/directoryListing";
export { WpiLibLogo, type WpiLibLogoProps } from "./BrandIcons/WpiLibLogo";
export { JavaLogo, type JavaLogoProps } from "./BrandIcons/JavaLogo";
export { FIRST, FirstCopyright } from "./FIRST/FIRST";
export { Logo } from "./Logo/Logo";
export { LogoSquare } from "./LogoSquare/LogoSquare";
export {
  ModalManagerProvider,
  useModal,
  showModal,
  showPanel,
  closeModal,
  type OverlayAnchor,
  type OverlayOptions,
  type OverlayPlacement,
  type OverlaySize,
  type OverlayVariant,
} from "./ModalManager/ModalManager";
export { useConfirm, type ConfirmOptions } from "./ConfirmDialog/ConfirmDialog";
export {
  StartLearningModal,
  type StartLearningColumn,
  type StartLearningModalProps,
  type StartLearningOption,
} from "./StartLearningModal/StartLearningModal";
export {
  StatusIcon,
  statusLabel,
  defaultStatusLabels,
  type StatusLabels,
  type LessonStatus,
} from "./StatusIcon/StatusIcon";
export { StatusIconHover } from "./StatusIcon/StatusIconHover";
export { Note, type NoteProps, type NoteVariant } from "./Note/Note";
export {
  Citation,
  CitationsProvider,
  CitationList,
  type CitationData,
} from "./Citation/Citation";
export { HoverCard, type HoverCardProps } from "./HoverCard/HoverCard";
export { Hint, type HintProps } from "./Hint/Hint";
export { Info } from "./Info/Info";
export {
  ImportanceBadge,
  type ImportanceBadgeProps,
  type LessonImportance,
} from "./ImportanceBadge/ImportanceBadge";
export { LessonLink, type LessonLinkProps } from "./LessonLink/LessonLink";
export { LoremIpsum } from "./LoremIpsum/LoremIpsum";
export {
  NavCard,
  type NavCardProps,
  type NavCardDirection,
} from "./NavCard/NavCard";
export {
  PlacementQuestionCard,
  type PlacementQuestionCardProps,
  type PlacementCoveredLesson,
} from "./PlacementQuestionCard/PlacementQuestionCard";
export {
  RapidReactField,
  type RapidReactFieldProps,
  type RapidReactFieldVariant,
} from "./fields/RapidReactField/RapidReactField";
export {
  SeekBar,
  formatMmSs,
  type SeekBarProps,
  type SeekBarEvent,
  type SeekBarEventKind,
} from "./SeekBar";
export { Spoiler, type SpoilerProps } from "./Spoiler/Spoiler";
export {
  TopBarShell,
  type TopBarShellProps,
  type TopBarVariant,
} from "./TopBarShell/TopBarShell";
