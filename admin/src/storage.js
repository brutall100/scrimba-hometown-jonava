// Kur keliauja paruoštos nuotraukos: Cloudflare R2 (S3 API) arba vietinis aplankas (kūrimui ir bandymams).
import { AwsClient } from 'aws4fetch';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

export function r2Storage({ accountId, accessKeyId, secretAccessKey, bucket, publicUrl }) {
  const aws = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  const base = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  const call = async (key, init) => {
    const res = await aws.fetch(`${base}/${key.split('/').map(encodeURIComponent).join('/')}`, init);
    if (!res.ok && !(init.method === 'DELETE' && res.status === 404)) throw new Error(`R2 ${init.method} ${key}: ${res.status}`);
  };
  return {
    url: (key) => `${publicUrl}/${key}`,
    put: (key, body, type, cache = 'public, max-age=31536000, immutable') => call(key, { method: 'PUT', body, headers: { 'Content-Type': type, 'Cache-Control': cache } }),
    remove: (key) => call(key, { method: 'DELETE' }),
    async read(key) {
      const res = await aws.fetch(`${base}/${key.split('/').map(encodeURIComponent).join('/')}`);
      if (!res.ok) throw new Error(`R2 GET ${key}: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}

export function localStorage(dir, publicUrl) {
  return {
    url: (key) => `${publicUrl}/${key}`,
    async put(key, body) {
      const file = join(dir, key);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, body);
    },
    async remove(key) { rmSync(join(dir, key), { force: true }); },
    async read(key) { return readFileSync(join(dir, key)); },
  };
}
