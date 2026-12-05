import {
  DEFAULT_MODEL,
  MAX_DIRECT_UPLOAD_BYTES,
  MAX_KEYTERM_LENGTH,
  MAX_KEYTERM_WORDS,
  MODEL_LABELS,
  VALID_ENTITY_DETECTION,
  VALID_MODELS,
  VALID_NUMBERS_FORMATS,
  VALID_TIMESTAMPS,
  capabilitiesFor,
} from "./constants";
import { AUDIO_TYPE_PRESETS, presetFor } from "./presets";
import type { EffectiveSettings, TranscriptionSubmission } from "./types";

export class SubmissionError extends Error {}

export interface SubmissionPayload {
  source_mode?: string;
  cloud_storage_url?: string;
  model_id?: string;
  language_code?: string;
  audio_type?: string;
  timestamps_granularity?: string;
  diarize?: string;
  tag_audio_events?: string;
  use_multi_channel?: string;
  no_verbatim?: string;
  zero_retention?: string;
  num_speakers?: string;
  diarization_threshold?: string;
  keyterms?: string;
  entity_detection?: string[];
  entity_detection_custom?: string;
  secondary_language_codes?: string;
  numbers_format?: string;
}

export interface SubmissionFile {
  fileName: string | null;
  fileBytes: number | null;
  fileContentType: string | null;
  /** Depends on whether this deployment can hand ElevenLabs a link instead of pushing the bytes. */
  maxBytes?: number;
}

const CHECKBOX_TRUE = new Set(["1", "true", "on", "yes"]);

function parseCheckbox(value: string | undefined): boolean | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return CHECKBOX_TRUE.has(value.trim().toLowerCase());
}

function parseTerms(value: string | undefined): string[] {
  return String(value ?? "")
    .replaceAll("\r", "\n")
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildSubmission(payload: SubmissionPayload, file: SubmissionFile): TranscriptionSubmission {
  const sourceMode = (payload.source_mode || "upload").trim();
  if (sourceMode !== "upload" && sourceMode !== "url") {
    throw new SubmissionError("Choose either a local file upload or an HTTPS URL.");
  }

  const modelId = (payload.model_id || DEFAULT_MODEL).trim();
  if (!VALID_MODELS.has(modelId)) {
    throw new SubmissionError("Choose a supported transcription model.");
  }

  const audioType = (payload.audio_type || "meeting").trim();
  if (!(audioType in AUDIO_TYPE_PRESETS)) {
    throw new SubmissionError("Choose a supported audio type.");
  }

  const cloudStorageUrl = (payload.cloud_storage_url || "").trim();
  const hasFile = Boolean(file.fileBytes && file.fileName);

  if (sourceMode === "upload") {
    if (!hasFile) {
      throw new SubmissionError("Choose a local file to upload.");
    }
    if (cloudStorageUrl) {
      throw new SubmissionError("Choose either a local file or an HTTPS URL, not both.");
    }
    const maxBytes = file.maxBytes ?? MAX_DIRECT_UPLOAD_BYTES;
    if ((file.fileBytes ?? 0) > maxBytes) {
      throw new SubmissionError(oversizeMessage(file.fileBytes ?? 0, maxBytes));
    }
  } else {
    if (!cloudStorageUrl) {
      throw new SubmissionError("Enter an HTTPS URL to transcribe.");
    }
    if (hasFile) {
      throw new SubmissionError("Choose either a local file or an HTTPS URL, not both.");
    }
    let parsed: URL;
    try {
      parsed = new URL(cloudStorageUrl);
    } catch {
      throw new SubmissionError("Cloud storage URL must be a valid HTTPS URL.");
    }
    if (parsed.protocol !== "https:" || !parsed.host) {
      throw new SubmissionError("Cloud storage URL must be a valid HTTPS URL.");
    }
  }

  const preset = presetFor(audioType);

  const diarizeInput = parseCheckbox(payload.diarize);
  const tagAudioEventsInput = parseCheckbox(payload.tag_audio_events);
  const noVerbatimInput = parseCheckbox(payload.no_verbatim);
  const useMultiChannel = parseCheckbox(payload.use_multi_channel) ?? false;
  const zeroRetention = parseCheckbox(payload.zero_retention) ?? false;

  let diarize = diarizeInput ?? preset.diarize ?? false;
  let tagAudioEvents = tagAudioEventsInput ?? preset.tag_audio_events ?? false;
  let noVerbatim = noVerbatimInput ?? preset.no_verbatim ?? false;

  const timestamps = (payload.timestamps_granularity || preset.timestamps_granularity || "word").trim();
  if (!VALID_TIMESTAMPS.has(timestamps)) {
    throw new SubmissionError("Choose a supported timestamp granularity.");
  }

  const rawSpeakers = (payload.num_speakers || "").trim();
  let numSpeakers: number | null = rawSpeakers ? Number(rawSpeakers) : (preset.num_speakers ?? null);
  if (numSpeakers !== null) {
    if (!Number.isInteger(numSpeakers) || numSpeakers < 1 || numSpeakers > 32) {
      throw new SubmissionError("Speaker count must be a whole number between 1 and 32.");
    }
  }

  const rawThreshold = (payload.diarization_threshold || "").trim();
  let diarizationThreshold: number | null = rawThreshold ? Number(rawThreshold) : null;
  if (diarizationThreshold !== null) {
    if (!Number.isFinite(diarizationThreshold) || diarizationThreshold < 0 || diarizationThreshold > 1) {
      throw new SubmissionError("Diarization threshold must be between 0 and 1.");
    }
    if (!diarize) {
      throw new SubmissionError("Turn on diarization before setting a diarization threshold.");
    }
    if (rawSpeakers) {
      throw new SubmissionError("Leave the speaker count blank when using a diarization threshold.");
    }
  }

  if (useMultiChannel) {
    diarize = false;
    numSpeakers = null;
    diarizationThreshold = null;
  }

  const capabilities = capabilitiesFor(modelId);
  const modelLabel = MODEL_LABELS[modelId] ?? modelId;
  const supportedBy = (feature: keyof typeof capabilities): string => {
    const models = [...VALID_MODELS].filter((id) => capabilitiesFor(id)[feature]).map((id) => MODEL_LABELS[id] ?? id);
    return models.length ? `${models.join(" and ")}, not ${modelLabel}` : `no model this app offers`;
  };

  let keyterms = parseTerms(payload.keyterms);
  const seen = new Set<string>();
  keyterms = keyterms.filter((term) => {
    const key = term.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
  for (const term of keyterms) {
    if (term.length > MAX_KEYTERM_LENGTH) {
      throw new SubmissionError(`Keyterm "${term}" is longer than ${MAX_KEYTERM_LENGTH} characters.`);
    }
    if (term.split(/\s+/).length > MAX_KEYTERM_WORDS) {
      throw new SubmissionError(`Keyterm "${term}" has more than ${MAX_KEYTERM_WORDS} words.`);
    }
    if (/[<>{}\[\]\\]/.test(term)) {
      throw new SubmissionError(`Keyterm "${term}" contains a character ElevenLabs refuses: < > { } [ ] or \\.`);
    }
  }
  if (capabilities.keyterms && keyterms.length > capabilities.max_keyterms) {
    throw new SubmissionError(`${modelLabel} accepts at most ${capabilities.max_keyterms} keyterms; ${keyterms.length} were given.`);
  }

  let entityDetection = [
    ...(payload.entity_detection ?? []),
    ...parseTerms(payload.entity_detection_custom),
  ]
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  entityDetection = [...new Set(entityDetection)];
  if (entityDetection.includes("all")) {
    entityDetection = ["all"];
  } else {
    for (const value of entityDetection) {
      if (!VALID_ENTITY_DETECTION.has(value) && !/^[a-z0-9_]+$/.test(value)) {
        throw new SubmissionError(`Unsupported entity type: ${value}`);
      }
    }
  }

  let secondaryLanguages = [...new Set(parseTerms(payload.secondary_language_codes).map((code) => code.toLowerCase()))];
  for (const code of secondaryLanguages) {
    if (!/^[a-z]{2,3}$/.test(code)) {
      throw new SubmissionError(`"${code}" is not a language code. Use two- or three-letter ISO codes, such as af or eng.`);
    }
  }

  const numbersFormat: string | null = (payload.numbers_format || "").trim().toLowerCase() || null;
  if (numbersFormat !== null && !VALID_NUMBERS_FORMATS.has(numbersFormat)) {
    throw new SubmissionError("Choose digits or words for number formatting, or leave it on the model default.");
  }

  // Only an explicit request is an error; a preset-supplied default is just dropped,
  // otherwise scribe_v1 could never run with a preset that turns no_verbatim on.
  if (!capabilities.no_verbatim) {
    if (noVerbatimInput === true) {
      throw new SubmissionError(`Reduced verbatim filler is available on ${supportedBy("no_verbatim")}.`);
    }
    noVerbatim = false;
  }
  if (!capabilities.keyterms && keyterms.length > 0) {
    throw new SubmissionError(`Keyterms are available on ${supportedBy("keyterms")}.`);
  }
  if (!capabilities.entity_detection && entityDetection.length > 0) {
    throw new SubmissionError(`Entity detection is available on ${supportedBy("entity_detection")}.`);
  }
  if (!capabilities.secondary_language_codes && secondaryLanguages.length > 0) {
    throw new SubmissionError(`Secondary languages are available on ${supportedBy("secondary_language_codes")}.`);
  }
  if (!capabilities.numbers_format && numbersFormat !== null) {
    throw new SubmissionError(`Number formatting is available on ${supportedBy("numbers_format")}.`);
  }

  const languageCode = (payload.language_code || "").trim() || null;
  // Naming the primary language again as a secondary one says nothing new.
  secondaryLanguages = secondaryLanguages.filter((code) => code !== languageCode?.toLowerCase());
  const sourceLabel = sourceMode === "upload" ? (file.fileName ?? "Uploaded file") : cloudStorageUrl;

  return {
    source_mode: sourceMode,
    model_id: modelId,
    language_code: languageCode,
    audio_type: audioType,
    diarize,
    num_speakers: numSpeakers,
    diarization_threshold: diarizationThreshold,
    tag_audio_events: tagAudioEvents,
    timestamps_granularity: timestamps,
    use_multi_channel: useMultiChannel,
    no_verbatim: noVerbatim,
    keyterms,
    entity_detection: entityDetection,
    secondary_language_codes: secondaryLanguages,
    numbers_format: numbersFormat,
    enable_logging: !zeroRetention,
    source_label: sourceLabel,
    cloud_storage_url: sourceMode === "url" ? cloudStorageUrl : null,
    file_name: sourceMode === "upload" ? file.fileName : null,
    file_content_type: sourceMode === "upload" ? file.fileContentType : null,
  };
}

export function buildApiFields(submission: TranscriptionSubmission): [string, string][] {
  const fields: [string, string][] = [
    ["model_id", submission.model_id],
    ["diarize", String(submission.diarize)],
    ["tag_audio_events", String(submission.tag_audio_events)],
    ["timestamps_granularity", submission.timestamps_granularity],
    ["use_multi_channel", String(submission.use_multi_channel)],
  ];

  if (submission.language_code) {
    fields.push(["language_code", submission.language_code]);
  }
  if (submission.cloud_storage_url) {
    fields.push(["cloud_storage_url", submission.cloud_storage_url]);
  }
  if (submission.num_speakers !== null) {
    fields.push(["num_speakers", String(submission.num_speakers)]);
  }
  if (submission.diarization_threshold !== null) {
    fields.push(["diarization_threshold", String(submission.diarization_threshold)]);
  }

  // Jobs replayed from before these settings existed carry none of them, hence the fallbacks.
  const capabilities = capabilitiesFor(submission.model_id);
  if (capabilities.no_verbatim) {
    fields.push(["no_verbatim", String(submission.no_verbatim)]);
  }
  if (capabilities.keyterms) {
    for (const term of submission.keyterms ?? []) {
      fields.push(["keyterms", term]);
    }
  }
  if (capabilities.entity_detection) {
    for (const entity of submission.entity_detection ?? []) {
      fields.push(["entity_detection", entity]);
    }
  }
  if (capabilities.secondary_language_codes) {
    for (const code of submission.secondary_language_codes ?? []) {
      fields.push(["secondary_language_codes", code]);
    }
  }
  if (capabilities.numbers_format && submission.numbers_format) {
    fields.push(["numbers_format", submission.numbers_format]);
  }

  return fields;
}

export function submissionDefaults(submission: TranscriptionSubmission): Record<string, unknown> {
  return {
    source_mode: submission.source_mode,
    model_id: submission.model_id,
    language_code: submission.language_code ?? "",
    audio_type: submission.audio_type,
    timestamps_granularity: submission.timestamps_granularity,
    diarize: submission.diarize,
    tag_audio_events: submission.tag_audio_events,
    use_multi_channel: submission.use_multi_channel,
    no_verbatim: submission.no_verbatim,
    zero_retention: !submission.enable_logging,
    num_speakers: submission.num_speakers,
    diarization_threshold: submission.diarization_threshold,
    keyterms: submission.keyterms.join("\n"),
    entity_detection: submission.entity_detection,
    entity_detection_custom: "",
    secondary_language_codes: submission.secondary_language_codes.join(", "),
    numbers_format: submission.numbers_format ?? "",
    cloud_storage_url: submission.cloud_storage_url ?? "",
  };
}

export function effectiveSettings(submission: TranscriptionSubmission): EffectiveSettings {
  return {
    source_mode: submission.source_mode,
    model_id: submission.model_id,
    language_code: submission.language_code,
    audio_type: submission.audio_type,
    diarize: submission.diarize,
    num_speakers: submission.num_speakers,
    diarization_threshold: submission.diarization_threshold,
    tag_audio_events: submission.tag_audio_events,
    timestamps_granularity: submission.timestamps_granularity,
    use_multi_channel: submission.use_multi_channel,
    no_verbatim: submission.no_verbatim,
    keyterms: submission.keyterms,
    entity_detection: submission.entity_detection,
    secondary_language_codes: submission.secondary_language_codes,
    numbers_format: submission.numbers_format,
    enable_logging: submission.enable_logging,
    source_label: submission.source_label,
    cloud_storage_url: submission.cloud_storage_url,
  };
}


/** Says which limit was hit and why, rather than leaving a number to be guessed at. */
export function oversizeMessage(bytes: number, maxBytes: number = MAX_DIRECT_UPLOAD_BYTES): string {
  const size = (value: number) =>
    value >= 1024 * 1024 * 1024
      ? `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`
      : `${(value / 1024 / 1024).toFixed(0)} MB`;

  if (maxBytes > MAX_DIRECT_UPLOAD_BYTES) {
    return `This file is ${size(bytes)}. ElevenLabs accepts up to ${size(maxBytes)} per file.`;
  }
  return (
    `This file is ${size(bytes)}. Cloudflare will not let this app forward more than ` +
    `${size(maxBytes)} to ElevenLabs in one request, so the transcription would be rejected ` +
    `after the upload finished. ElevenLabs itself would accept the file; the limit is on the way ` +
    `through. Configure R2 signing so ElevenLabs can download the audio directly, or shorten or ` +
    `re-encode the recording to get under the limit.`
  );
}
