import { supabase } from './supabaseClient';
import { PRIVATE_CHAT_MEDIA_REF_PREFIX, isPrivateChatMediaReference } from '../domains/storage/privateChatMedia';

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

  const uploadResponse = await fetch(authorization.uploadUrl, {
    method: 'PUT',
    headers: authorization.headers || { 'Content-Type': contentType },
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error('Não foi possível guardar o anexo no armazenamento privado.');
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
  return isPrivateChatMediaReference(value) ||
    (typeof value === 'string' && value.startsWith(PRIVATE_CHAT_MEDIA_REF_PREFIX));
}
