export interface Env {
  DB: D1Database;
  TRANSCRIPTS: R2Bucket;
  JOB_QUEUE: Queue<JobMessage>;
  ASSETS: Fetcher;
  ELEVENLABS_API_URL?: string;

  // R2's S3 API credentials, used only to sign a short-lived download URL for the audio so
  // ElevenLabs can fetch it straight from the bucket. Absent means that path is off and audio is
  // pushed through the Worker instead, which Cloudflare caps at 100 MiB.
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
}

export interface JobMessage {
  job_id: string;
  /** "poll" messages check on a transcription already submitted, rather than starting one. */
  kind?: "run" | "poll";
  transcription_id?: string;
  poll_attempt?: number;
  /** R2 key holding the uploaded audio, for upload-mode jobs. */
  upload_key?: string;
  upload_bytes?: number;
  /** Absolute origin captured at submission, so the consumer can sign an audio URL. */
  origin?: string;
}

export interface TranscriptionSubmission {
  source_mode: "upload" | "url";
  model_id: string;
  language_code: string | null;
  audio_type: string;
  diarize: boolean;
  num_speakers: number | null;
  diarization_threshold: number | null;
  tag_audio_events: boolean;
  timestamps_granularity: string;
  use_multi_channel: boolean;
  no_verbatim: boolean;
  keyterms: string[];
  entity_detection: string[];
  secondary_language_codes: string[];
  numbers_format: string | null;
  enable_logging: boolean;
  source_label: string;
  cloud_storage_url: string | null;
  file_name: string | null;
  file_content_type: string | null;
}

/** One traceable step in a job's life, appended as it happens. */
export interface JobStage {
  stage: string;
  at: string;
  detail?: string;
}

export interface EffectiveSettings {
  stages?: JobStage[];
  source_mode?: string;
  model_id?: string;
  language_code?: string | null;
  audio_type?: string;
  diarize?: boolean;
  num_speakers?: number | null;
  diarization_threshold?: number | null;
  tag_audio_events?: boolean;
  timestamps_granularity?: string;
  use_multi_channel?: boolean;
  no_verbatim?: boolean;
  keyterms?: string[];
  entity_detection?: string[];
  secondary_language_codes?: string[];
  numbers_format?: string | null;
  enable_logging?: boolean;
  source_label?: string;

  batch_id?: string;
  batch_index?: number;
  batch_count?: number;
  hidden_at?: string | null;
  hidden_reason?: string | null;
  hidden_message?: string | null;
  hidden_by_job_id?: string | null;
  remote_deleted_at?: string | null;
  remote_delete_status?: string | null;
  remote_presence_status?: string | null;
  remote_presence_message?: string | null;
  remote_presence_checked_at?: string | null;
  last_known_transcription_id?: string | null;

  upload_key?: string;
  upload_bytes?: number;
  /** Absolute origin captured at submission, so the consumer can sign an audio URL. */
  origin?: string;
  cloud_storage_url?: string | null;
  [key: string]: unknown;
}

export interface JobRecord {
  /** Which account owns this job. Null only for rows written before accounts existed. */
  account_id?: string | null;
  job_id: string;
  transcription_id: string | null;
  created_at: string;
  source_type: string;
  source_label: string;
  model: string;
  language: string | null;
  audio_type: string;
  status: string;
  status_detail: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  effective_settings: EffectiveSettings;
  transcript_preview: string | null;
  detected_language: string | null;
  response_json_path: string | null;
}

export interface KeytermPreset {
  name: string;
  terms: string[];
}

/** Raw ElevenLabs speech-to-text response. Shape varies by model and options. */
export interface TranscriptResponse {
  text?: string;
  language_code?: string;
  words?: TranscriptWord[];
  transcripts?: TranscriptChannel[];
  entities?: RawEntity[];
  [key: string]: unknown;
}

export interface TranscriptWord {
  text?: string;
  start?: number;
  end?: number;
  start_time?: number;
  end_time?: number;
  type?: string;
  speaker?: string | number;
  speaker_id?: string | number;
  speaker_label?: string | number;
  channel_index?: number;
  [key: string]: unknown;
}

export interface TranscriptChannel {
  text?: string;
  language_code?: string;
  channel_index?: number;
  speaker?: string;
  words?: TranscriptWord[];
  [key: string]: unknown;
}

export interface RawEntity {
  text?: string;
  entity_type?: string;
  type?: string;
  start?: number;
  end?: number;
  [key: string]: unknown;
}

export interface Cue {
  start: number;
  end: number;
  text: string;
  speaker: string | null;
  speaker_key: string | null;
}

export interface TimelineEntry {
  index: number;
  start: number;
  end: number;
  speaker: string | null;
  speaker_key: string | null;
  text: string;
}

export interface SpeakerProfile {
  speaker_key: string;
  speaker_label: string;
  assigned_name: string | null;
  quotes: { start: number; end: number; text: string }[];
}
