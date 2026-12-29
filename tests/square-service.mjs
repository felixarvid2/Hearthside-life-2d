import { squareServer } from '../services/square.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
const origin = 'https://example.org',
  folder = mkdtempSync(join(tmpdir(), 'square-test-'));
const worldKey = randomBytes(32).toString('hex'),
  marketKey = randomBytes(32).toString('hex');
const server = squareServer({ folder, origin, worldKey, marketKey });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const host = 'http://127.0.0.1:' + server.address().port;
const read = (key = worldKey, route = 'world', site = origin) =>
  fetch(host + '/' + route + '.json', { headers: { authorization: 'Bearer ' + key, origin: site } });
const put = (key, route, item, etag = '*') =>
  fetch(host + '/' + route + '.json', {
    method: 'PUT',
    body: JSON.stringify(item),
    headers: {
      authorization: 'Bearer ' + key,
      origin,
      'content-type': 'application/json',
      [etag === '*' ? 'if-none-match' : 'if-match']: etag,
    },
  });
try {
  const world = { format: 'hearthside-world', world: { households: {}, clock: { minutes: 0 } } };
  assert.equal((await read(marketKey)).status, 401);
  assert.equal((await read(worldKey, 'world', 'https://another.example')).status, 403);
  assert.equal((await put(worldKey, 'world', world)).status, 201);
  assert.equal((await put(worldKey, 'world', world)).status, 412);
  const r = await read();
  assert.deepEqual(await r.json(), world);
  console.log('PASS private save isolation, origin and first-write guard');
  const results = await Promise.all(
    [1, 2].map((n) => put(worldKey, 'world', { ...world, device: n }, r.headers.get('etag'))),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 412]);
  console.log('PASS concurrent devices cannot overwrite the winning version');
  assert.equal((await read(marketKey, 'world-previous')).status, 401);
  assert.deepEqual(await (await read(worldKey, 'world-previous')).json(), world);
  assert.equal((await put(worldKey, 'world-previous', world)).status, 405);
  console.log('PASS private recovery file after competing updates');
  const item = {
    author: 'A',
    tag: 'home',
    data: JSON.stringify({ format: 'hearthside.design', version: 1 }),
  };
  const shelf = { format: 'hearthside-market', version: 1, items: [item] };
  assert.equal((await put(marketKey, 'market', world)).status, 422);
  assert.equal((await put(marketKey, 'market', shelf)).status, 201);
  const shared = await read(marketKey, 'market');
  assert.equal(
    (await put(marketKey, 'market', { ...shelf, items: [] }, shared.headers.get('etag'))).status,
    409,
  );
  assert.equal(
    (await put(marketKey, 'market', { ...shelf, items: [item, item] }, shared.headers.get('etag'))).status,
    200,
  );
  console.log('PASS shared market append, no deletion or world files');
} finally {
  server.close();
  await once(server, 'close');
  rmSync(folder, { recursive: true });
}
