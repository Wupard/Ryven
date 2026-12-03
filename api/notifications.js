const repository = 'Wupard/Ryven';
const github = 'https://api.github.com/repos/' + repository;
const repositoryUrl = 'https://github.com/' + repository;
const releaseTag = /^android-v(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/;

async function requestGitHub(path) {
  const response = await fetch(github + path, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
  return response.json();
}

function updateNotice(release) {
  const match = releaseTag.exec(release.tag_name);
  if (!match || release.draft || release.prerelease || !release.assets?.some(asset => asset.name === 'Ryven.apk')) return [];
  const publishedAt = Date.parse(release.published_at);
  if (!Number.isFinite(publishedAt)) return [];

  const [, major, minor, patch] = match.map(Number);
  const version = match.slice(1).join('.');
  return [{
    id: release.tag_name,
    title: 'Ryven ' + version + ' yayında',
    body: 'Yeni Android sürümünü ve sürüm notlarını GitHub’da görebilirsin.',
    publishedAt,
    url: repositoryUrl + '/releases/tag/' + release.tag_name,
    versionCode: major * 1_000_000 + minor * 1_000 + patch,
  }];
}

function adminNotice(issue) {
  if (issue.pull_request || issue.user?.login?.toLowerCase() !== 'wupard' || issue.author_association !== 'OWNER') return [];
  const title = issue.title?.trim();
  const body = issue.body?.replace(/<!--[\s\S]*?-->/g, '').trim();
  const publishedAt = Date.parse(issue.created_at);
  if (!title || !body || !Number.isFinite(publishedAt)) return [];
  return [{
    id: 'duyuru-' + issue.number,
    title: title.slice(0, 120),
    body: body.slice(0, 2000),
    publishedAt,
    url: repositoryUrl + '/issues/' + issue.number,
  }];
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
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300, stale-if-error=1800');
    return res.status(200).json({ notices });
  } catch (error) {
    console.error('Ryven announcement feed unavailable', error.message);
    return res.status(503).json({ error: 'Bildirimler alınamadı.' });
  }
}
