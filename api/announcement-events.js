import { createHmac, timingSafeEqual } from 'node:crypto';
import { announcementRepository, updateNotice, adminNotice } from '../server/announcement-sources.js';
import { sendAnnouncementPush } from '../server/announcement-push.js';

export const config = { api: { bodyParser: false } };

async function readPayload(req) {
  const parts = [];
  let length = 0;
  for await (const data of req) {
    const bytes = Buffer.from(data);
    length += bytes.length;
    if (length > 1024 * 1024) return null;
    parts.push(bytes);
  }
  return Buffer.concat(parts);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const secret = process.env.RYVEN_GITHUB_WEBHOOK_SECRET;
  if (!secret || !process.env.RYVEN_FCM_SERVICE_ACCOUNT_JSON) return res.status(503).end();
  const signature = req.headers['x-hub-signature-256'];
  if (typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(signature)) return res.status(401).end();

  const body = await readPayload(req);
  if (!body) return res.status(413).end();
  const expected = createHmac('sha256', secret).update(body).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return res.status(401).end();

  let event;
  try { event = JSON.parse(body); } catch { return res.status(400).end(); }
  if (event?.repository?.full_name !== announcementRepository) return res.status(204).end();
  const kind = req.headers['x-github-event'];
  let notice;
  if (kind === 'release' && event.action === 'published' && event.release) {
    [notice] = updateNotice(event.release);
  }
  if (kind === 'issues' && event.issue
      && (event.action === 'opened' || (event.action === 'labeled' && event.label?.name === 'duyuru'))) {
    [notice] = adminNotice(event.issue);
  }
  if (!notice) return res.status(204).end();
  try {
    await sendAnnouncementPush(notice);
    return res.status(204).end();
  } catch (error) {
    console.error('Ryven FCM send failed', error.response?.status ?? error.name);
    return res.status(502).end();
  }
}
