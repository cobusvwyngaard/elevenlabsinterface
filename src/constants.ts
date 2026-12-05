export interface Option {
  value: string;
  label: string;
}

export const AUDIO_TYPES: Option[] = [
  { value: "lecture", label: "Lecture" },
  { value: "meeting", label: "Meeting" },
  { value: "focus_group", label: "Focus group" },
  { value: "interview", label: "Interview" },
  { value: "podcast", label: "Podcast" },
  { value: "dictation", label: "Dictation" },
  { value: "custom", label: "Custom" },
];

export const MODELS: Option[] = [
  { value: "scribe_v3", label: "Scribe v3" },
  { value: "scribe_v2", label: "Scribe v2" },
  { value: "scribe_v1", label: "Scribe v1" },
];

export const DEFAULT_MODEL = "scribe_v3";

/**
 * What each model accepts beyond the basics. Features are gated by this table rather than by
 * comparing against one model id, so a newer model does not silently lose them.
 */
export interface ModelCapabilities {
  no_verbatim: boolean;
  keyterms: boolean;
  /** ElevenLabs refuses a request carrying more keyterms than this. */
  max_keyterms: number;
  entity_detection: boolean;
  secondary_language_codes: boolean;
  numbers_format: boolean;
}

export const MODEL_CAPABILITIES: Record<string, ModelCapabilities> = {
  scribe_v3: {
    no_verbatim: true,
    keyterms: true,
    max_keyterms: 1000,
    entity_detection: true,
    secondary_language_codes: true,
    numbers_format: true,
  },
  scribe_v2: {
    no_verbatim: true,
    keyterms: true,
    max_keyterms: 100,
    entity_detection: true,
    secondary_language_codes: false,
    numbers_format: false,
  },
  scribe_v1: {
    no_verbatim: false,
    keyterms: false,
    max_keyterms: 0,
    entity_detection: false,
    secondary_language_codes: false,
    numbers_format: false,
  },
};

export function capabilitiesFor(modelId: string): ModelCapabilities {
  return MODEL_CAPABILITIES[modelId] ?? MODEL_CAPABILITIES.scribe_v1;
}

export const NUMBERS_FORMATS: Option[] = [
  { value: "", label: "Model default" },
  { value: "digits", label: "Digits (42)" },
  { value: "words", label: "Words (forty-two)" },
];

/** ElevenLabs' per-term keyterm limits. */
export const MAX_KEYTERM_LENGTH = 50;
export const MAX_KEYTERM_WORDS = 5;

export const TIMESTAMP_GRANULARITIES: Option[] = [
  { value: "none", label: "None" },
  { value: "word", label: "Word" },
  { value: "character", label: "Character" },
];

export const ENTITY_DETECTION_OPTIONS: Option[] = [
  { value: "all", label: "All" },
  { value: "pii", label: "PII" },
  { value: "phi", label: "PHI" },
  { value: "pci", label: "PCI" },
  { value: "other", label: "Other" },
  { value: "offensive_language", label: "Offensive language" },
];

export const LANGUAGES: Option[] = [
  { value: "", label: "Auto detect" },
  { value: "en", label: "English" },
  { value: "af", label: "Afrikaans" },
  { value: "ar", label: "Arabic" },
  { value: "de", label: "German" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "he", label: "Hebrew" },
  { value: "hi", label: "Hindi" },
  { value: "it", label: "Italian" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "nl", label: "Dutch" },
  { value: "pl", label: "Polish" },
  { value: "pt", label: "Portuguese" },
  { value: "ru", label: "Russian" },
  { value: "sv", label: "Swedish" },
  { value: "tr", label: "Turkish" },
  { value: "uk", label: "Ukrainian" },
  { value: "vi", label: "Vietnamese" },
  { value: "zh", label: "Chinese" },
];

function labelMap(options: Option[]): Record<string, string> {
  return Object.fromEntries(options.map((option) => [option.value, option.label]));
}

export const AUDIO_TYPE_LABELS = labelMap(AUDIO_TYPES);
export const MODEL_LABELS = labelMap(MODELS);
export const ENTITY_DETECTION_LABELS = labelMap(ENTITY_DETECTION_OPTIONS);

export const VALID_MODELS = new Set(MODELS.map((option) => option.value));
export const VALID_TIMESTAMPS = new Set(TIMESTAMP_GRANULARITIES.map((option) => option.value));
export const VALID_ENTITY_DETECTION = new Set(ENTITY_DETECTION_OPTIONS.map((option) => option.value));
export const VALID_NUMBERS_FORMATS = new Set(NUMBERS_FORMATS.map((option) => option.value).filter(Boolean));

export const TERMINAL_JOB_STATUSES = new Set(["success", "error", "cancelled"]);

export const INTERRUPTED_JOB_MESSAGE =
  "This job was interrupted before it finished and cannot be resumed. Start it again if you still need the transcript.";
export const CANCELLED_JOB_MESSAGE =
  "Cancelled locally. ElevenLabs may still finish processing and charge credits for work already started.";

export const TRANSCRIPT_PREVIEW_LIMIT = 800;

/**
 * The largest audio file this Worker can forward to ElevenLabs.
 *
 * Cloudflare caps a request body at 100 MiB on the Free and Pro plans, and the cap applies to a
 * Worker's outgoing subrequest as well as to incoming traffic. Measured against the live Worker:
 * a 103,809,024 byte body is forwarded and answered normally, and 105,906,176 bytes comes back
 * 413 in 30ms, before any of it is sent. ElevenLabs itself is not the constraint — the same
 * 138 MB upload by curl from outside is accepted and answered.
 *
 * A few KB is held back for the multipart framing, which counts toward the same body.
 */
export const MAX_DIRECT_UPLOAD_BYTES = 100 * 1024 * 1024 - 8 * 1024;

/**
 * The largest file ElevenLabs will fetch from a URL, per their documentation.
 *
 * This is the ceiling once the audio is handed over as a signed link instead of being pushed
 * through the Worker, which is the whole reason for signing one.
 */
export const MAX_LINKED_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
