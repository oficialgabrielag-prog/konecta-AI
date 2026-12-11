import assert from 'node:assert/strict';
import test from 'node:test';
import { createR2PresignedUrl, type R2ServerConfig } from '../src/domains/storage/r2Server';

const config: R2ServerConfig = {
  accountId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  bucketName: 'konecta-chat-private',
  bucketId: '',
  endpoint: 'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com',
  publicBaseUrl: '',
  workerUrl: '',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  region: 'auto',
  configured: true,
};

test('private chat PUT presign binds the exact MIME header and supports a 10-minute upload window', () => {
  const signed = createR2PresignedUrl({
    method: 'PUT',
    objectKey: 'konecta/chat_private/a1b2c3d4-e5f6-4789-8123-456789abcdef/b1b2c3d4-e5f6-4789-8123-456789abcdef/c1b2c3d4-e5f6-4789-8123-456789abcdef.webm',
    contentType: 'audio/webm',
    expiresSec: 600,
    now: new Date('2026-12-11T14:00:00.000Z'),
    config,
  });

  const url = new URL(signed.url);
  assert.equal(url.searchParams.get('X-Amz-Expires'), '600');
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'content-type;host');
  assert.equal(signed.headers['Content-Type'], 'audio/webm');
  assert.equal(url.hostname, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com');
});

test('presigned upload expiration is bounded to one hour and never below one minute', () => {
  const key = 'konecta/chat_private/a1b2c3d4-e5f6-4789-8123-456789abcdef/b1b2c3d4-e5f6-4789-8123-456789abcdef/c1b2c3d4-e5f6-4789-8123-456789abcdef.jpg';
  const short = createR2PresignedUrl({ method: 'PUT', objectKey: key, contentType: 'image/jpeg', expiresSec: 1, config });
  const long = createR2PresignedUrl({ method: 'PUT', objectKey: key, contentType: 'image/jpeg', expiresSec: 9999, config });
  assert.equal(new URL(short.url).searchParams.get('X-Amz-Expires'), '60');
  assert.equal(new URL(long.url).searchParams.get('X-Amz-Expires'), '3600');
});
