const github = 'https://api.github.com';
const issues = '/repos/Wupard/Ryven/issues';

export type AnnouncementIssue = {
  node_id: string;
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  created_at: string;
  user: { login: string } | null;
  author_association: string;
  labels: { name: string }[];
  pull_request?: unknown;
};

async function request<T>(token: string, path: string, method = 'GET', input?: object): Promise<T> {
  const response = await fetch(github + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      ...(input ? { 'Content-Type': 'application/json' } : {}),
    },
    body: input ? JSON.stringify(input) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('GitHub erişim iznini kontrol et.');
    throw new Error('GitHub işlemi tamamlanamadı. Tekrar dene.');
  }
  return response.json();
}

function isAnnouncement(issue: AnnouncementIssue) {
  return !issue.pull_request && issue.author_association === 'OWNER'
    && issue.user?.login.toLowerCase() === 'wupard'
    && issue.labels.some(label => label.name === 'duyuru');
}

async function requireAnnouncement(token: string, number: number) {
  const issue = await request<AnnouncementIssue>(token, issues + '/' + number);
  if (!isAnnouncement(issue)) throw new Error('Bu kayıt bir Ryven duyurusu değil.');
  return issue;
}

export async function listAnnouncementIssues(token: string) {
  const account = await request<{ login: string }>(token, '/user');
  if (account.login.toLowerCase() !== 'wupard') throw new Error('Wupard hesabına ait bir GitHub erişim anahtarı kullan.');

  const notices: AnnouncementIssue[] = [];
  for (let page = 1; ; page++) {
    const batch = await request<AnnouncementIssue[]>(token, issues + '?state=all&labels=duyuru&per_page=100&page=' + page);
    notices.push(...batch.filter(isAnnouncement));
    if (batch.length < 100) return notices;
  }
}

export function publishAnnouncement(token: string, title: string, body: string) {
  return request<AnnouncementIssue>(token, issues, 'POST', { title, body, labels: ['duyuru'] });
}

export async function editAnnouncement(token: string, number: number, title: string, body: string) {
  await requireAnnouncement(token, number);
  return request<AnnouncementIssue>(token, issues + '/' + number, 'PATCH', { title, body });
}

export async function deleteAnnouncement(token: string, number: number) {
  const issue = await requireAnnouncement(token, number);
  const result = await request<{ data?: { deleteIssue?: object }; errors?: unknown[] }>(token, '/graphql', 'POST', {
    query: 'mutation DeleteAnnouncement($id: ID!) { deleteIssue(input: { issueId: $id }) { clientMutationId } }',
    variables: { id: issue.node_id },
  });
  if (result.errors?.length || !result.data?.deleteIssue) {
    throw new Error('GitHub duyuruyu silemedi. Depo sahibi hesabının silme iznini kontrol et.');
  }
}
