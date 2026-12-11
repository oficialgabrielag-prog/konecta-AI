import { supabase } from './supabaseClient';
const PRIVATE_CHAT_MEDIA_REF_PREFIX = 'konecta-private-chat:v1:';
const PRIVATE_CHAT_MEDIA_ALLOWED_EXTENSIONS = new Set([
  'jpg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov', 'mkv', '3gp',
  'mp3', 'm4a', 'aac', 'wav', 'ogg', 'pdf', 'doc', 'docx', 'xls',
  'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'epub', 'rtf', 'txt', 'csv',
]);

// Client-only validation: keep server R2/S3 and Node crypto modules out of the browser bundle.
function isPrivateChatMediaReference(value: unknown): boolean {
  if (typeof value !== 'string' || !value.startsWith(PRIVATE_CHAT_MEDIA_REF_PREFIX)) return false;
  const objectKey = value.slice(PRIVATE_CHAT_MEDIA_REF_PREFIX.length);
  if (objectKey.length > 512 || objectKey.includes('..') || objectKey.includes('\\') || objectKey.includes('//')) return false;
  const match = /^konecta\/chat_private\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.([a-z0-9]{2,8})$/i.exec(objectKey);
  if (!match) return false;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuid.test(match[1]) && uuid.test(match[2]) && uuid.test(match[3]) &&
    PRIVATE_CHAT_MEDIA_ALLOWED_EXTENSIONS.has(match[4].toLowerCase());
}

interface PrivateChatMediaStatus {
  enabled: boolean;
  ready: boolean;
}

async function getAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (error || !token) throw new Error('Inicia sessão para aceder aos anexos da conversa.');
  return token;
}

async function readJsonResponse(response: Response): Promise<any> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'Pedido de anexo privado recusado.');
  }
  return payload;
}

export async function getPrivateChatMediaStatus(): Promise<PrivateChatMediaStatus> {
  const response = await fetch('/api/private-chat-media/status', {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  return readJsonResponse(response);
}

/**
 * Returns null only when the server explicitly reports that the feature is disabled.
 * A configured-but-broken private storage flow fails closed and never falls back to public Cloudinary.
 */
export async function uploadPrivateChatAttachment(
  file: File,
  conversationId: string
): Promise<string | null> {
  const status = await getPrivateChatMediaStatus();
  if (!status.enabled) return null;
  if (!status.ready) {
    throw new Error('Os anexos privados estão ativados, mas o armazenamento privado ainda não está configurado.');
  }

  const token = await getAccessToken();
  const contentType = String(file.type || '').split(';')[0].trim().toLowerCase();
  if (!contentType) throw new Error('O navegador não identificou o tipo deste ficheiro.');

  const authorization = await readJsonResponse(await fetch('/api/private-chat-media/upload', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      conversationId,
      contentType,
      sizeBytes: file.size,
    }),
  }));

  if (
    typeof authorization?.uploadUrl !== 'string' ||
    typeof authorization?.attachmentRef !== 'string' ||
    !isPrivateChatMediaReference(authorization.attachmentRef)
  ) {
    throw new Error('O servidor devolveu uma autorização de envio inválida.');
  }

  let uploadResponse: Response;
  try {
    uploadResponse = await fetch(authorization.uploadUrl, {
      method: 'PUT',
      headers: authorization.headers || { 'Content-Type': contentType },
      body: file,
    });
  } catch (error: any) {
    const detail = typeof error?.message === 'string' ? ` Detalhe: ${error.message}` : '';
    throw new Error(`Falha de ligação ao Cloudflare R2 durante o envio do anexo. Verifica a origem autorizada no CORS do bucket privado.${detail}`);
  }
  if (!uploadResponse.ok) {
    const detail = (await uploadResponse.text().catch(() => '')).trim().slice(0, 240);
    throw new Error(
      `Cloudflare R2 recusou o anexo (HTTP ${uploadResponse.status}).${detail ? ` ${detail}` : ''}`
    );
  }

  const completed = await readJsonResponse(await fetch('/api/private-chat-media/complete', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      conversationId,
      attachmentRef: authorization.attachmentRef,
    }),
  }));

  if (completed?.success !== true || completed?.attachmentRef !== authorization.attachmentRef) {
    throw new Error('O servidor não confirmou o anexo privado.');
  }

  return authorization.attachmentRef;
}

export async function getAuthorizedPrivateChatMediaUrl(messageId: string): Promise<string> {
  if (!messageId || messageId.startsWith('temp-')) {
    throw new Error('A mensagem ainda não possui um identificador válido.');
  }
  const token = await getAccessToken();
  const payload = await readJsonResponse(await fetch(
    `/api/private-chat-media/${encodeURIComponent(messageId)}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    }
  ));
  if (typeof payload?.url !== 'string' || !/^https:\/\//i.test(payload.url)) {
    throw new Error('O servidor não autorizou a leitura do anexo.');
  }
  return payload.url;
}

export function isPrivateChatMediaUrlReference(value: unknown): boolean {
  return isPrivateChatMediaReference(value);
}
