import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { mock, test } from 'node:test';

const sends = [];
let failSend = false;
mock.module('google-auth-library', { exports: { GoogleAuth: class {
  constructor({ scopes }) {
    assert.deepEqual(scopes, ['https://www.googleapis.com/auth/firebase.messaging']);
  }
  async getClient() {
    return { request: async request => {
      sends.push(request);
      if (failSend) throw Object.assign(new Error(), { response: { status: 403 } });
    } };
  }
} } });
const { default: handler } = await import('../api/announcement-events.js');
const secret = randomBytes(32).toString('hex');
const notice = {
  action: 'opened',
  repository: { full_name: 'Wupard/Ryven' },
  issue: {
    number: 123, user: { login: 'Wupard' }, author_association: 'OWNER',
    labels: [{ name: 'duyuru' }], title: 'Test duyurusu', body: 'Yerel test içeriği',
    created_at: '2026-12-04T09:00:00Z',
  },
};

async function request(event, { kind = 'issues', signature, method = 'POST' } = {}) {
  const body = Buffer.from(JSON.stringify(event));
  const req = {
    method,
    headers: {
      'x-github-event': kind,
      'x-hub-signature-256': signature ?? 'sha256=' + createHmac('sha256', secret).update(body).digest('hex'),
    },
    async *[Symbol.asyncIterator]() { yield body; },
  };
  const response = {
    headers: {}, code: undefined,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    end() {},
  };
  await handler(req, response);
  return response;
}

test('webhook blocks unconfigured, unsigned and ineligible requests before FCM', async () => {
  delete process.env.RYVEN_GITHUB_WEBHOOK_SECRET;
  delete process.env.RYVEN_FCM_SERVICE_ACCOUNT_JSON;
  assert.equal((await request(notice)).code, 503);
  process.env.RYVEN_GITHUB_WEBHOOK_SECRET = secret;
  process.env.RYVEN_FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({ project_id: 'wfit-9de7b' });
  assert.equal((await request(notice, { method: 'GET' })).headers.Allow, 'POST');
  assert.equal((await request(notice, { signature: 'sha256=' + '0'.repeat(64) })).code, 401);
  assert.equal((await request({ ...notice, repository: { full_name: 'Another/Repo' } })).code, 204);
  assert.equal((await request({ ...notice, issue: { ...notice.issue, labels: [] } })).code, 204);
  assert.equal(sends.length, 0);
});

test('a signed eligible event produces one Android data message and handles FCM rejection', async () => {
  process.env.RYVEN_GITHUB_WEBHOOK_SECRET = secret;
  process.env.RYVEN_FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({ project_id: 'wfit-9de7b' });
  assert.equal((await request(notice)).code, 204);
  assert.equal(sends.length, 1);
  const [{ url, data: { message } }] = sends;
  assert.equal(url, 'https://fcm.googleapis.com/v1/projects/wfit-9de7b/messages:send');
  assert.equal(message.topic, 'ryven-announcements');
  assert.equal(message.notification, undefined);
  assert.equal(message.android.priority, 'HIGH');
  assert.deepEqual(message.data, {
    type: 'announcement', id: 'duyuru-123', title: 'Test duyurusu', body: 'Yerel test içeriği',
    url: 'https://github.com/Wupard/Ryven/issues/123', publishedAt: String(Date.parse(notice.issue.created_at)),
  });
  failSend = true;
  const logger = mock.method(console, 'error', () => {});
  try {
    assert.equal((await request(notice)).code, 502);
    assert.deepEqual(logger.mock.calls[0].arguments, ['Ryven FCM send failed', 403]);
  } finally {
    logger.mock.restore();
  }
});
