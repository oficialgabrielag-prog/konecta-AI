import { getR2Config, type R2ServerConfig } from './r2Server';

export const PRIVATE_CHAT_MEDIA_REF_PREFIX = 'konecta-private-chat:v1:';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/3gpp': '3gp',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/epub+zip': 'epub',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
  'text/plain': 'txt',
  'text/csv': 'csv',
};

const ALLOWED_EXTENSIONS = new Set(Object.values(MIME_EXTENSIONS));

export interface PrivateChatUploadValidation {
  valid: boolean;
  normalizedMime: string;
  extension?: string;
  maxBytes?: number;
  reason?: string;
}

export function validatePrivateChatUpload(input: {
  contentType?: string;
  sizeBytes?: number;
}): PrivateChatUploadValidation {
  const normalizedMime = String(input.contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const extension = MIME_EXTENSIONS[normalizedMime];
  if (!extension) {
    return {
      valid: false,
      normalizedMime,
      reason: 'Tipo de ficheiro não permitido para anexos privados.',
    };
  }

  const sizeBytes = Number(input.sizeBytes || 0);
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, normalizedMime, reason: 'Tamanho do ficheiro inválido.' };
  }

  const maxBytes = normalizedMime.startsWith('image/')
    ? 10 * 1024 * 1024
    : normalizedMime.startsWith('video/') || normalizedMime.startsWith('audio/')
      ? 100 * 1024 * 1024
      : 30 * 1024 * 1024;

  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      normalizedMime,
      maxBytes,
      reason: `O ficheiro excede o limite de ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
    };
  }

  return { valid: true, normalizedMime, extension, maxBytes };
}

export function buildPrivateChatMediaObjectKey(input: {
  conversationId: string;
  senderId: string;
  objectId: string;
  extension: string;
}): string {
  const { conversationId, senderId, objectId } = input;
  const extension = String(input.extension || '').toLowerCase();
  if (![conversationId, senderId, objectId].every((value) => UUID_PATTERN.test(value))) {
    throw new Error('Identificador inválido para anexo privado.');
  }
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error('Extensão inválida para anexo privado.');
  }

  return `konecta/chat_private/${conversationId.toLowerCase()}/${senderId.toLowerCase()}/${objectId.toLowerCase()}.${extension}`;
}

export function createPrivateChatMediaReference(objectKey: string): string {
  if (!isValidPrivateChatMediaKey(objectKey)) {
    throw new Error('Referência de anexo privado inválida.');
  }
  return `${PRIVATE_CHAT_MEDIA_REF_PREFIX}${objectKey}`;
}

export function parsePrivateChatMediaReference(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith(PRIVATE_CHAT_MEDIA_REF_PREFIX)) {
    return null;
  }
  const objectKey = value.slice(PRIVATE_CHAT_MEDIA_REF_PREFIX.length);
  return isValidPrivateChatMediaKey(objectKey) ? objectKey : null;
}

export function isPrivateChatMediaReference(value: unknown): boolean {
  return parsePrivateChatMediaReference(value) !== null;
}

export function isPrivateChatMediaKeyForMessage(
  objectKey: string,
  conversationId: string,
  senderId: string
): boolean {
  if (!UUID_PATTERN.test(conversationId) || !UUID_PATTERN.test(senderId)) return false;
  const prefix = `konecta/chat_private/${conversationId.toLowerCase()}/${senderId.toLowerCase()}/`;
  if (!objectKey.startsWith(prefix)) return false;
  return isValidPrivateChatMediaKey(objectKey);
}

export function isValidPrivateChatMediaKey(objectKey: string): boolean {
  if (typeof objectKey !== 'string' || objectKey.length > 512) return false;
  if (objectKey.includes('..') || objectKey.includes('\\') || objectKey.includes('//')) return false;
  const match = /^konecta\/chat_private\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.([a-z0-9]{2,8})$/i.exec(objectKey);
  if (!match) return false;
  return UUID_PATTERN.test(match[1]) &&
    UUID_PATTERN.test(match[2]) &&
    UUID_PATTERN.test(match[3]) &&
    ALLOWED_EXTENSIONS.has(match[4].toLowerCase());
}

/**
 * Uses a separate bucket and credentials. Never falls back to the public media bucket.
 * Required server-only variables:
 * CHAT_PRIVATE_R2_BUCKET_NAME, CHAT_PRIVATE_R2_ACCESS_KEY_ID,
 * CHAT_PRIVATE_R2_SECRET_ACCESS_KEY and CHAT_PRIVATE_R2_ACCOUNT_ID.
 */
export function getPrivateChatR2Config(
  env: NodeJS.ProcessEnv = process.env
): R2ServerConfig | null {
  const bucketName = String(env.CHAT_PRIVATE_R2_BUCKET_NAME || '').trim();
  const accountId = String(env.CHAT_PRIVATE_R2_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const accessKeyId = String(env.CHAT_PRIVATE_R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(env.CHAT_PRIVATE_R2_SECRET_ACCESS_KEY || '').trim();

  if (
    !bucketName ||
    !/^[a-f0-9]{32}$/i.test(accountId) ||
    !accessKeyId ||
    !secretAccessKey
  ) return null;

  const publicConfig = getR2Config(env);
  if (
    accountId.toLowerCase() === publicConfig.accountId.toLowerCase() &&
    bucketName === publicConfig.bucketName
  ) return null;

  const privateBucketId = String(env.CHAT_PRIVATE_R2_BUCKET_ID || '').trim();
  if (
    privateBucketId &&
    accountId.toLowerCase() === publicConfig.accountId.toLowerCase() &&
    privateBucketId === publicConfig.bucketId
  ) return null;

  // Use only the canonical HTTPS endpoint for the account; do not accept a
  // caller-controlled host that could receive signed S3 requests.
  const config = getR2Config({
    R2_ACCOUNT_ID: accountId,
    R2_BUCKET_NAME: bucketName,
    R2_BUCKET_ID: privateBucketId,
    R2_ENDPOINT: `https://${accountId}.r2.cloudflarestorage.com`,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_REGION: String(env.CHAT_PRIVATE_R2_REGION || 'auto'),
    R2_PUBLIC_BASE_URL: '',
    R2_WORKER_URL: '',
  } as NodeJS.ProcessEnv);

  if (
    !config.configured ||
    config.bucketName === publicConfig.bucketName && config.accountId === publicConfig.accountId
  ) return null;
  return {
    ...config,
    bucketId: privateBucketId,
    publicBaseUrl: '',
    workerUrl: '',
  };
}
