export async function resizePhoto(file: File, limit: number) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, limit / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.82);
  } finally {
    image.close();
  }
}

export type Photo = { id: string; date: string; view: string; note: string; src: string };
type Encrypted = { id: string; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
async function transaction<T>(
  scope: string,
  mode: IDBTransactionMode,
  operation: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ryven:photos:' + scope, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction('photos', mode);
      tx.onabort = () => reject(tx.error);
      const request = operation(tx.objectStore('photos'));
      tx.oncomplete = () => resolve(request.result);
    });
  } finally {
    database.close();
  }
}

export function photoVault(scope: string, secret: string) {
  const key = crypto.subtle.importKey(
    'raw',
    Uint8Array.from(atob(secret), (c) => c.charCodeAt(0)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  const params = (id: string, iv: Uint8Array<ArrayBuffer>) => ({
    name: 'AES-GCM',
    iv,
    additionalData: new TextEncoder().encode(scope + ':' + id),
  });
  return {
    async save(photo: Photo) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        params(photo.id, iv),
        await key,
        new TextEncoder().encode(JSON.stringify(photo)),
      );
      await transaction(scope, 'readwrite', (s) => s.put({ id: photo.id, data, iv }));
    },
    async list() {
      const rows: Encrypted[] = await transaction(scope, 'readonly', (s) => s.getAll());
      return Promise.all(
        rows.map(async (row) => {
          const data = await crypto.subtle.decrypt(params(row.id, row.iv), await key, row.data);
          return JSON.parse(new TextDecoder().decode(data)) as Photo;
        }),
      );
    },
    remove: (id: string) => transaction(scope, 'readwrite', (s) => s.delete(id)),
  };
}
