import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPrivateChatMediaObjectKey,
  createPrivateChatMediaReference,
  isPrivateChatMediaKeyForMessage,
  isPrivateChatMediaReference,
  parsePrivateChatMediaReference,
  validatePrivateChatUpload,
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
    contentType: 'application/x-msdownload',
    sizeBytes: 1024,
  }).valid, false);
  assert.equal(validatePrivateChatUpload({
    contentType: 'video/mp4',
    sizeBytes: 101 * 1024 * 1024,
  }).valid, false);
});
