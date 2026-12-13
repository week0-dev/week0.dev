export type RecorderCodec = {
  /** MIME passed to `new MediaRecorder(stream, { mimeType })`. */
  recorderMime: string;
  /** MIME to store on R2 as the object's content-type. */
  storageMime: string;
  /** File extension the recording is stored under. */
  extension: StorageExtension;
  /** WebM MediaRecorder output lacks a duration header; needs
   *  fix-webm-duration before upload or browsers see Infinity. */
  needsWebmDurationFix: boolean;
};

export type StorageExtension = "webm" | "ogg" | "mp4";

const CANDIDATES: readonly RecorderCodec[] = [
  {
    recorderMime: "audio/webm;codecs=opus",
    storageMime: "audio/webm",
    extension: "webm",
    needsWebmDurationFix: true,
  },
  {
    recorderMime: "audio/webm",
    storageMime: "audio/webm",
    extension: "webm",
    needsWebmDurationFix: true,
  },
  {
    recorderMime: "audio/ogg;codecs=opus",
    storageMime: "audio/ogg",
    extension: "ogg",
    needsWebmDurationFix: false,
  },
  {
    recorderMime: "audio/mp4;codecs=mp4a.40.2",
    storageMime: "audio/mp4",
    extension: "mp4",
    needsWebmDurationFix: false,
  },
];

/** First MediaRecorder-supported codec in preference order, or null when
 *  MediaRecorder isn't available at all (very old Safari). */
export function chooseRecorderCodec(): RecorderCodec | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const c of CANDIDATES) {
    if (MediaRecorder.isTypeSupported(c.recorderMime)) return c;
  }
  return null;
}

/** Inverse of `recorderMime → extension`: given the stored file extension,
 *  what content-type should the server write / serve. */
export function storageContentTypeFor(ext: StorageExtension): string {
  switch (ext) {
    case "webm":
      return "audio/webm";
    case "ogg":
      return "audio/ogg";
    case "mp4":
      return "audio/mp4";
  }
}

/** Candidate list for tests + consumers that want to inspect order. */
export const recorderCodecCandidates: readonly RecorderCodec[] = CANDIDATES;
