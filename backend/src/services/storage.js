const fs = require('fs/promises');
const path = require('path');
const cfg = require('../config');

let s3;
function s3Client() {
  if (!s3) {
    const { S3Client } = require('@aws-sdk/client-s3');
    s3 = new S3Client({
      region: cfg.storage.region,
      endpoint: cfg.storage.endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: cfg.storage.accessKey, secretAccessKey: cfg.storage.secretKey }
    });
  }
  return s3;
}

function localPath(key) {
  const full = path.resolve(cfg.storage.dir, key);
  if (!full.startsWith(cfg.storage.dir + path.sep)) throw new Error('Chave de armazenamento inválida.');
  return full;
}

async function put(key, body, contentType) {
  if (cfg.storage.driver === 's3') {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    await s3Client().send(new PutObjectCommand({ Bucket: cfg.storage.bucket, Key: key, Body: body, ContentType: contentType }));
    return;
  }
  const file = localPath(key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body);
}

async function get(key) {
  if (cfg.storage.driver === 's3') {
    const { GetObjectCommand } = require('@aws-sdk/client-s3');
    const out = await s3Client().send(new GetObjectCommand({ Bucket: cfg.storage.bucket, Key: key }));
    return Buffer.from(await out.Body.transformToByteArray());
  }
  return fs.readFile(localPath(key));
}

async function removePrefix(prefix) {
  if (cfg.storage.driver === 's3') {
    const { ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
    // Com a barra final, "games/ab" não apaga por engano "games/abc". A listagem vem em páginas de até 1000 objetos.
    const Prefix = prefix.endsWith('/') ? prefix : prefix + '/';
    let token;
    do {
      const list = await s3Client().send(new ListObjectsV2Command({ Bucket: cfg.storage.bucket, Prefix, ContinuationToken: token }));
      if (list.Contents?.length) {
        await s3Client().send(new DeleteObjectsCommand({ Bucket: cfg.storage.bucket, Delete: { Objects: list.Contents.map((o) => ({ Key: o.Key })) } }));
      }
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
    return;
  }
  await fs.rm(localPath(prefix), { recursive: true, force: true });
}

async function remove(key) {
  if (cfg.storage.driver === 's3') {
    const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
    await s3Client().send(new DeleteObjectCommand({ Bucket: cfg.storage.bucket, Key: key }));
    return;
  }
  await fs.rm(localPath(key), { force: true });
}

module.exports = { put, get, remove, removePrefix };
