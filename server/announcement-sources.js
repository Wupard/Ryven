export const announcementRepository = 'Wupard/Ryven';
const repositoryUrl = 'https://github.com/' + announcementRepository;
const releaseTag = /^android-v(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/;

export function updateNotice(release) {
  const match = releaseTag.exec(release.tag_name);
  if (!match || release.draft || release.prerelease || !release.assets?.some(asset => asset.name === 'Ryven.apk')) return [];
  const publishedAt = Date.parse(release.published_at);
  if (!Number.isFinite(publishedAt)) return [];

  const [, major, minor, patch] = match.map(Number);
  const version = match.slice(1).join('.');
  return [{
    id: release.tag_name,
    title: 'Ryven ' + version + ' yayında',
    body: 'Sürüm notlarını incelemek için Ryven’de Güncelleme Merkezi’ni aç.',
    publishedAt,
    url: repositoryUrl + '/releases/tag/' + release.tag_name,
    versionCode: major * 1_000_000 + minor * 1_000 + patch,
  }];
}

export function adminNotice(issue) {
  if (issue.pull_request || issue.user?.login?.toLowerCase() !== 'wupard' || issue.author_association !== 'OWNER'
    || !issue.labels?.some(label => label.name === 'duyuru')) return [];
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
