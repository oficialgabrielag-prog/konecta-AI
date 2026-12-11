import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPrivateChatMediaObjectKey,
  createPrivateChatMediaReference,
  isPrivateChatMediaKeyForMessage,
  isPrivateChatMediaReference,
  parsePrivateChatMediaReference,
  validatePrivateChatUpload,
  getPrivateChatR2Config,
} from '../src/domains/storage/privateChatMedia';

const conversationId = 'a1b2c3d4-e5f6-4789-8123-456789abcdef';
const senderId = 'b1b2c3d4-e5f6-4789-8123-456789abcdef';
const objectId = 'c1b2c3d4-e5f6-4789-8123-456789abcdef';

test('builds an opaque, conversation-scoped private object key', () => {
  const key = buildPrivateChatMediaObjectKey({
    conversationId,
    senderId,
    objectId,
    extension: 'pdf',
  });
  assert.equal(
    key,
    `konecta/chat_private/${conversationId}/${senderId}/${objectId}.pdf`
  );
  assert.equal(isPrivateChatMediaKeyForMessage(key, conversationId, senderId), true);
});

test('rejects identifiers or extensions that could escape the private namespace', () => {
  assert.throws(() => buildPrivateChatMediaObjectKey({
    conversationId: '../public',
    senderId,
    objectId,
    extension: 'pdf',
  }));
  assert.throws(() => buildPrivateChatMediaObjectKey({
    conversationId,
    senderId,
    objectId,
    extension: 'html',
  }));
});

test('encodes and parses only valid private chat references', () => {
  const key = buildPrivateChatMediaObjectKey({
    conversationId,
    senderId,
    objectId,
    extension: 'mp4',
  });
  const reference = createPrivateChatMediaReference(key);
  assert.equal(isPrivateChatMediaReference(reference), true);
  assert.equal(parsePrivateChatMediaReference(reference), key);
  assert.equal(parsePrivateChatMediaReference('https://example.com/file.mp4'), null);
});

test('does not accept another conversation or sender key', () => {
  const key = buildPrivateChatMediaObjectKey({
    conversationId,
    senderId,
    objectId,
    extension: 'jpg',
  });
  assert.equal(isPrivateChatMediaKeyForMessage(key, conversationId, senderId), true);
  assert.equal(isPrivateChatMediaKeyForMessage(key, senderId, conversationId), false);
});

test('validates MIME types and limits before signing uploads', () => {
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/jpeg',
    sizeBytes: 1024,
  }).valid, true);
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/png',
    sizeBytes: 1024,
  }).valid, true);
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/webp',
    sizeBytes: 1024,
  }).valid, true);
  const voiceNote = validatePrivateChatUpload({
    contentType: 'audio/webm',
    sizeBytes: 2 * 1024 * 1024,
  });
  assert.equal(voiceNote.valid, true);
  assert.equal(voiceNote.extension, 'webm');
  assert.equal(validatePrivateChatUpload({
    contentType: 'application/vnd.oasis.opendocument.text',
    sizeBytes: 1024,
  }).valid, true);
  assert.equal(validatePrivateChatUpload({
    contentType: 'application/epub+zip',
    sizeBytes: 1024,
  }).valid, true);
  assert.equal(validatePrivateChatUpload({
    contentType: 'application/x-msdownload',
    sizeBytes: 1024,
  }).valid, false);
  assert.equal(validatePrivateChatUpload({
    contentType: 'video/mp4',
    sizeBytes: 101 * 1024 * 1024,
  }).valid, false);
});

test('never falls back to the public media bucket', () => {
  const sharedSettings = {
    R2_ACCOUNT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    R2_BUCKET_NAME: 'konecta-media',
    CHAT_PRIVATE_R2_ACCOUNT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    CHAT_PRIVATE_R2_ACCESS_KEY_ID: 'test-access-key',
    CHAT_PRIVATE_R2_SECRET_ACCESS_KEY: 'test-secret-key',
  } as NodeJS.ProcessEnv;

  assert.equal(getPrivateChatR2Config({
    ...sharedSettings,
    CHAT_PRIVATE_R2_BUCKET_NAME: 'konecta-media',
  } as NodeJS.ProcessEnv), null);

  const privateConfig = getPrivateChatR2Config({
    ...sharedSettings,
    CHAT_PRIVATE_R2_BUCKET_NAME: 'konecta-chat-private',
  } as NodeJS.ProcessEnv);
  assert.equal(privateConfig?.bucketName, 'konecta-chat-private');
  assert.equal(privateConfig?.bucketId, '');
  assert.equal(privateConfig?.endpoint, 'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com');
  assert.equal(privateConfig?.publicBaseUrl, '');
  assert.equal(privateConfig?.workerUrl, '');
});

test('rejects malformed, traversal, and cross-conversation object keys', () => {
  const validKey = buildPrivateChatMediaObjectKey({
    conversationId,
    senderId,
    objectId,
    extension: 'jpg',
  });
  assert.equal(isPrivateChatMediaKeyForMessage(validKey, conversationId, senderId), true);
  assert.equal(isPrivateChatMediaKeyForMessage(validKey, conversationId, objectId), false);
  assert.equal(isPrivateChatMediaKeyForMessage(validKey.replace('/chat_private/', '/chat/'), conversationId, senderId), false);
  assert.equal(isPrivateChatMediaKeyForMessage(validKey.replace('.jpg', '.html'), conversationId, senderId), false);
  assert.equal(parsePrivateChatMediaReference('konecta-private-chat:v1:../konecta/posts/a.jpg'), null);
});

test('enforces exact MIME allowlist and byte boundaries', () => {
  const imageLimit = 10 * 1024 * 1024;
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/jpeg; charset=binary',
    sizeBytes: imageLimit,
  }).valid, true);
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/jpeg',
    sizeBytes: imageLimit + 1,
  }).valid, false);
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/jpeg',
    sizeBytes: 0,
  }).valid, false);
  assert.equal(validatePrivateChatUpload({
    contentType: 'image/jpeg',
    sizeBytes: 1.5,
  }).valid, false);
  assert.equal(validatePrivateChatUpload({
    contentType: 'application/octet-stream',
    sizeBytes: 1024,
  }).valid, false);
});

test('refuses a private bucket ID that aliases the public bucket', () => {
  const aliasedSettings = {
    R2_ACCOUNT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    R2_BUCKET_NAME: 'konecta-media',
    R2_BUCKET_ID: 'public-bucket-id',
    CHAT_PRIVATE_R2_ACCOUNT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    CHAT_PRIVATE_R2_BUCKET_NAME: 'konecta-chat-private',
    CHAT_PRIVATE_R2_BUCKET_ID: 'public-bucket-id',
    CHAT_PRIVATE_R2_ACCESS_KEY_ID: 'test-access-key',
    CHAT_PRIVATE_R2_SECRET_ACCESS_KEY: 'test-secret-key',
  } as NodeJS.ProcessEnv;

  assert.equal(getPrivateChatR2Config(aliasedSettings), null);
});

test('private bucket is unavailable when any required credential is missing', () => {
  const settings = {
    CHAT_PRIVATE_R2_BUCKET_NAME: 'konecta-chat-private',
    CHAT_PRIVATE_R2_ACCOUNT_ID: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    CHAT_PRIVATE_R2_ACCESS_KEY_ID: 'test-access-key',
  } as NodeJS.ProcessEnv;

  assert.equal(getPrivateChatR2Config(settings), null);
});

