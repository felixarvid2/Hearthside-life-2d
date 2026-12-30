// Optional, single-process storage for a private save and a shared creator shelf.
// Bind only to loopback. A TLS proxy must forward If-Match, If-None-Match and Authorization.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { timingSafeEqual, createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function squareServer({ folder, origin, worldKey, marketKey }) {
  if (
    !folder ||
    !origin ||
    new URL(origin).origin !== origin ||
    !worldKey ||
    !marketKey ||
    worldKey === marketKey ||
    [worldKey, marketKey].some((v) => !/^[A-Za-z0-9_-]{32,128}$/.test(v))
  )
    throw Error('Provide storage, one game origin and two different private keys.');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const etag = (data) => '"' + createHash('sha256').update(data).digest('hex') + '"';
  return createServer(async (req, res) => {
    const end = (status, body = '') => {
      res.writeHead(status);
      res.end(body);
    };
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.headers.origin && req.headers.origin !== origin) return end(403);
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,If-Match,If-None-Match');
    res.setHeader('Access-Control-Expose-Headers', 'ETag');
    const previous = req.url === '/world-previous.json';
    const world = previous || req.url === '/world.json';
    if (!world && req.url !== '/market.json') return end(404);
    if (req.method === 'OPTIONS') return end(204);
    const token = Buffer.from(req.headers.authorization || ''),
      expected = Buffer.from('Bearer ' + (world ? worldKey : marketKey));
    if (token.length !== expected.length || !timingSafeEqual(token, expected)) return end(401);
    const file = join(folder, previous ? 'world-previous.json' : world ? 'world.json' : 'market.json');
    try {
      if (req.method === 'GET') {
        if (!existsSync(file)) return end(404);
        const data = readFileSync(file);
        res.setHeader('ETag', etag(data));
        return end(200, data);
      }
      if (previous || req.method !== 'PUT') return end(405);
      if (!req.headers['content-type']?.startsWith('application/json')) return end(415);
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > 25 * 1024 * 1024) return end(413);
        chunks.push(part);
      }
      const body = Buffer.concat(chunks);
      let a;
      try {
        a = JSON.parse(body);
      } catch {
        return end(400);
      }
      if (world) {
        if (a?.format !== 'hearthside-world' || !a.world?.households || !a.world.clock) return end(422);
      } else if (
        a?.format !== 'hearthside-market' ||
        a.version !== 1 ||
        !Array.isArray(a.items) ||
        a.items.length > 100 ||
        !a.items.every((v) => {
          if (
            !v ||
            typeof v.data !== 'string' ||
            v.data.length > 4e6 ||
            typeof v.author !== 'string' ||
            v.author.length > 40 ||
            typeof v.tag !== 'string' ||
            v.tag.length > 50
          )
            return false;
          try {
            return ['hearthside.design', 'hearthside-addon','hearthside-life/household'].includes(JSON.parse(v.data)?.format);
          } catch {
            return false;
          }
        })
      )
        return end(422);
      // Compare only after the upload, then commit atomically without yielding.
      const old = existsSync(file) ? readFileSync(file) : null;
      if (old ? req.headers['if-match'] !== etag(old) : req.headers['if-none-match'] !== '*') return end(412);
      if (!world) {
        const before = old ? JSON.parse(old).items : [];
        if (
          a.items.length !== before.length + 1 ||
          before.some((item, i) => JSON.stringify(a.items[i]) !== JSON.stringify(item))
        )
          return end(409);
      }
      writeFileSync(file + '.new', body, { mode: 0o600 });
      if (world && old) {
        const prev = join(folder, 'world-previous.json');
        writeFileSync(prev + '.new', old, { mode: 0o600 });
        renameSync(prev + '.new', prev);
      }
      renameSync(file + '.new', file);
      res.setHeader('ETag', etag(body));
      return end(old ? 200 : 201);
    } catch {
      return end(500);
    }
  });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const {
    SQUARE_FOLDER: folder,
    SQUARE_ORIGIN: origin,
    SQUARE_WORLD_KEY: worldKey,
    SQUARE_MARKET_KEY: marketKey,
    PORT,
  } = process.env;
  squareServer({ folder, origin, worldKey, marketKey }).listen(Number(PORT || 8787), '127.0.0.1');
}
