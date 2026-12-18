// --- HTTP ---

export interface SendSmsRequest {
  phone: string;
  content: string;
}

export interface TemplateSmsRequest {
  phone: string;
  templateKey: string;
  params: Record<string, string>;
}

// --- Domain ---

export interface SmsResult {
  success: boolean;
  messageId?: string;
  smscount?: number;
  error?: string;
}

export enum SmsStatus {
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
  QUEUED = 'queued',
}

// --- Template ---

export interface TemplateEngineResult {
  success: boolean;
  content?: string;
  missingParams?: string[];
}

// --- Queue ---

export interface QueueMessage {
  id: string;
  phone: string;
  content: string;
  retryCount: number;
  createdAt: number;
}

export interface QueueStats {
  pending: number;
  dead: number;
}

// --- Validation ---

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  success: boolean;
  errors: ValidationError[];
}
