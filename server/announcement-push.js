import { GoogleAuth } from 'google-auth-library';

const project = 'wfit-9de7b';
let messagingAuth;

function shorten(text, limit) {
  let result = '';
  let bytes = 0;
  for (const character of text) {
    bytes += Buffer.byteLength(character);
    if (bytes > limit) break;
    result += character;
  }
  return result;
}

export async function sendAnnouncementPush(notice) {
  if (!messagingAuth) {
    const credentials = JSON.parse(process.env.RYVEN_FCM_SERVICE_ACCOUNT_JSON);
    if (credentials.project_id !== project) throw new Error('Unexpected Firebase project');
    messagingAuth = new GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
    });
  }

  const client = await messagingAuth.getClient();
  await client.request({
    url: `https://fcm.googleapis.com/v1/projects/${project}/messages:send`,
    method: 'POST',
    timeout: 8000,
    data: { message: {
      topic: 'ryven-announcements',
      android: { priority: 'HIGH', ttl: '86400s' },
      data: {
        type: 'announcement',
        id: notice.id,
        title: shorten(notice.title, 300),
        body: shorten(notice.body, 1100),
        url: notice.url,
        publishedAt: String(notice.publishedAt),
        ...(notice.versionCode ? { versionCode: String(notice.versionCode) } : {}),
      },
    } },
  });
}
