import { announcementRepository, updateNotice, adminNotice } from '../server/announcement-sources.js';

const github = 'https://api.github.com/repos/' + announcementRepository;

async function requestGitHub(path) {
  const response = await fetch(github + path, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000),
  });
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
      requestGitHub('/releases/latest'),
      requestGitHub('/issues?state=open&labels=duyuru&sort=created&per_page=20'),
    ]);
    const notices = [...updateNotice(release), ...issues.flatMap(adminNotice)]
      .sort((a, b) => b.publishedAt - a.publishedAt);
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300, stale-if-error=1800');
    return res.status(200).json({ notices });
  } catch (error) {
    console.error('Ryven announcement feed unavailable', error.message);
    return res.status(503).json({ error: 'Bildirimler alınamadı.' });
  }
}
