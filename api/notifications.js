import { announcementRepository, updateNotice, adminNotice } from '../server/announcement-sources.js';

const github = 'https://api.github.com/repos/' + announcementRepository;

async function requestGitHub(path, signal) {
  const response = await fetch(github + path, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });
  if (path === '/releases/latest' && response.status === 404) return [];
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
  const data = await response.json();
  return Array.isArray(data) ? data : [data];
}

// Only page through history when the inbox requests it. Share one timeout across pages.
async function historyPages(path, signal) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = await requestGitHub(path + 'per_page=100&page=' + page, signal);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  try {
    // Background notification workers only need the current release.
    const history = req.query?.history === '1';
    const signal = AbortSignal.timeout(5000);
    const issuePath = '/issues?state=open&labels=duyuru&sort=created&';
    const [releases, issues] = await Promise.all([
      history ? historyPages('/releases?', signal) : requestGitHub('/releases/latest', signal),
      history ? historyPages(issuePath, signal) : requestGitHub(issuePath + 'per_page=20', signal),
    ]);
    const notices = [...releases.flatMap(updateNotice), ...issues.flatMap(adminNotice)]
      .sort((a, b) => b.publishedAt - a.publishedAt);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ notices });
  } catch (error) {
    console.error('Ryven announcement feed unavailable', error.message);
    return res.status(503).json({ error: 'Bildirimler alınamadı.' });
  }
}
