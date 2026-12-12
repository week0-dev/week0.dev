export type ActiveFileEvent = { t: number; type: "active-file"; file: string };

export type FileCreateEvent = {
  t: number;
  type: "file-create";
  file: string;
  initialContent: string;
};

export type FileDeleteEvent = { t: number; type: "file-delete"; file: string };

export type FileRenameEvent = {
  t: number;
  type: "file-rename";
  from: string;
  to: string;
};
