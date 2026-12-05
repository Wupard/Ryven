import { announcementRepository, updateNotice, adminNotice } from '../server/announcement-sources.js';

const github = 'https://api.github.com/repos/' + announcementRepository;

async function requestGitHub(path, optional = false) {
  const response = await fetch(github + path, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000),
  });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
  return response.json();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  try {
    const [release, issues] = await Promise.all([
      requestGitHub('/releases/latest', true),
      requestGitHub('/issues?state=open&labels=duyuru&sort=created&per_page=20'),
    ]);
    const notices = [...(release ? updateNotice(release) : []), ...issues.flatMap(adminNotice)]
      .sort((a, b) => b.publishedAt - a.publishedAt);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ notices });
  } catch (error) {
    console.error('Ryven announcement feed unavailable', error.message);
    return res.status(503).json({ error: 'Bildirimler alınamadı.' });
  }
}
