// Vercel Function. Only this server sees DATABASE_URL. The decryption key stays in the owner's browser.
const { createHash, publicEncrypt, randomBytes } = require('node:crypto');
const { neon } = require('@neondatabase/serverless');

const ORIGINS = new Set(['https://xusimoooo.github.io', 'https://simoooo.vercel.app']);
const OWNER_SPKI = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAu9497E9z81+m0LHMIt4nLS3mbJQRUjpIkIoQIxWtFn0ZMhRroGI7Y2qgGFZtAiaWMmAFZ+G0G1nugHFppioetSQqtgp2IM3zoJETGyIFdDCKRq3kbvfSfjZRwS4b7DfdeoXkp0T6yCGsqiXYhbTTM4InhikapyDIjkJds8HIWBaE6hZlvtkOZRdUXjY7+4ht/Grpb+HVVmy+/4n/sVmSn1AaGXXCYM6sc1YaFiN2vu7603ShZ3gMNEIHsIscAGTHjL+MzcKLuyeA6MaKXxor9grcV8bhr1zLKLkXepOlFG9GfH0Nfts3al8sKZPg2cd5N2ItK++5Kdl59SnraEQh7QIDAQAB';
const digest = input => createHash('sha256').update(input).digest('hex');
const LIMIT = 48;
const MAX_BYTES = 56000;
let query;
let ready;

async function provision(sql) {
  await sql('CREATE SCHEMA IF NOT EXISTS simo_private');
  // One row per visit. A delayed retry cannot overwrite a more recent revision.
  await sql(`CREATE TABLE IF NOT EXISTS simo_private.visits (
    seq bigserial PRIMARY KEY, kind text NOT NULL, slot text NOT NULL,
    revision bigint NOT NULL, envelope text NOT NULL, UNIQUE(kind,slot))`);
  await sql(`CREATE TABLE IF NOT EXISTS simo_private.grants (
    token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL)`);
  await sql(`CREATE TABLE IF NOT EXISTS simo_private.links (
    slug text PRIMARY KEY, label text NOT NULL, envelope text NOT NULL,
    active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now())`);
}

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const RESERVED_SLUGS = new Set(['v2','api','assets','images','portfolio','ai','lead','index','404']);
const validSlug = (s) => typeof s === 'string' && SLUG_RE.test(s) && !RESERVED_SLUGS.has(s);

const validB64 = (v, n) => typeof v === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(v) &&
  v.length % 4 === 0 && (n ? Buffer.from(v,'base64').length === n : v.length >= 24);

function validRow(r) {
  const box = r?.envelope;
  return typeof r?.key === 'string' && /^[0-9a-f]{64}$/.test(r.key) &&
    Number.isSafeInteger(r.rev) && r.rev > 0 && box?.v === 2 &&
    Object.keys(box).length === 4 && validB64(box.ek, 256) &&
    validB64(box.iv, 12) && validB64(box.ct);
}

function validLinkEnvelope(box) {
  return box && typeof box === 'object' && Object.keys(box).length === 3 &&
    validB64(box.s, 16) && validB64(box.iv, 12) && validB64(box.ct);
}

// Short-lived, instance-local burst guard. Never log client addresses or message bodies.
const buckets = new Map();
function allowed(req, action) {
  const minute = Math.floor(Date.now()/60000);
  const key = digest(minute + ':' + (req.headers['x-real-ip'] || req.socket?.remoteAddress || '') + ':' + action);
  if (buckets.size > 2048) for (const [k,b] of buckets) if (b.minute !== minute) buckets.delete(k);
  const n = (buckets.get(key)?.n || 0) + 1;
  buckets.set(key, { minute, n });
  return n <= (action === 'challenge' ? 12 : action === 'link_resolve' ? 30 : 120);
}

async function handle(req, res) {
  const origin = req.headers.origin;
  const reply = (code, data) => res.status(code).json(data);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Origin');
  if (!ORIGINS.has(origin)) return reply(403, {error:'origin'});
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age','600');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return reply(405, {error:'method'});
  if (+req.headers['content-length'] > MAX_BYTES) return reply(413, {error:'size'});
  let body;
  try {
    const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString() : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > MAX_BYTES) return reply(413, {error:'size'});
    body = JSON.parse(raw);
  } catch { return reply(400, {error:'json'}); }
  const action = body?.action;
  if (!['save','challenge','read','import','delete','link_resolve','link_list','link_save','link_delete'].includes(action)) return reply(400, {error:'action'});
  if (!allowed(req, action)) return reply(429, {error:'rate'});
  const write = ['save','import','delete'].includes(action);
  const rows = body.rows;
  if (write && (!Array.isArray(rows) || !rows.length || rows.length > (action === 'import' ? 24 : 1)
    || !rows.every(validRow) || new Set(rows.map(r=>r.key)).size !== rows.length)) {
    return reply(400, {error:'rows'});
  }
  const owner = action !== 'save' && action !== 'challenge' && action !== 'link_resolve';
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
  if (owner && !token) return reply(401, {error:'owner'});
  const url = process.env.SIMO_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) return reply(503, {error:'unconfigured'});
  if (!query) {
    const db = neon(url);
    query = (text, params = []) => db.query(text, params);
  }
  if (!ready) ready = provision(query).catch(err => { ready = null; throw err; });
  await ready;
  if (action === 'challenge') {
    // A caller only receives an encrypted, short-lived capability. A PIN never goes over the wire.
    const nonce = randomBytes(32).toString('hex');
    const box = publicEncrypt({key:Buffer.from(OWNER_SPKI,'base64'),format:'der',type:'spki',oaepHash:'sha256'},
      Buffer.from('insights-read-v1:' + nonce));
    await query(`WITH expired AS (DELETE FROM simo_private.grants WHERE expires_at <= now())
      INSERT INTO simo_private.grants VALUES ($1, now() + interval '10 minutes')`, [digest(nonce)]);
    return reply(200, {challenge:box.toString('base64')});
  }
  if (action === 'link_resolve') {
    const slug = String(body.slug || '').trim().toLowerCase();
    if (!validSlug(slug)) return reply(200, {ok:false});
    const found = await query(
      `SELECT slug, label, envelope FROM simo_private.links WHERE slug=$1 AND active=true LIMIT 1`,
      [slug]
    );
    if (!found.length) return reply(200, {ok:false});
    let envelope = null;
    try { envelope = JSON.parse(found[0].envelope); } catch {}
    return reply(200, envelope ? {ok:true, slug:found[0].slug, label:found[0].label, envelope} : {ok:false});
  }
  if (owner && !(await query('SELECT 1 FROM simo_private.grants WHERE token_hash=$1 AND expires_at>now()', [digest(token)])).length) {
    return reply(401, {error:'expired'});
  }
  if (action === 'link_list') {
    const items = await query(
      `SELECT slug, label, active, extract(epoch from updated_at)::bigint * 1000 AS "updatedAt"
       FROM simo_private.links ORDER BY updated_at DESC`
    );
    return reply(200, {items});
  }
  if (action === 'link_save') {
    const slug = String(body.slug || '').trim().toLowerCase();
    if (!validSlug(slug)) return reply(400, {error:'slug'});
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 48) : null;
    const active = body.active !== false;
    if (body.envelope !== undefined) {
      if (!validLinkEnvelope(body.envelope)) return reply(400, {error:'envelope'});
      await query(
        `INSERT INTO simo_private.links(slug, label, envelope, active, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (slug) DO UPDATE SET
           label=EXCLUDED.label, envelope=EXCLUDED.envelope, active=EXCLUDED.active, updated_at=now()`,
        [slug, label || '', JSON.stringify(body.envelope), active]
      );
    } else {
      const updated = await query(
        `UPDATE simo_private.links SET label=COALESCE($2, label), active=$3, updated_at=now()
         WHERE slug=$1 RETURNING slug`,
        [slug, label, active]
      );
      if (!updated.length) return reply(404, {error:'not_found'});
    }
    return reply(200, {ok:true, slug});
  }
  if (action === 'link_delete') {
    const slug = String(body.slug || '').trim().toLowerCase();
    if (!validSlug(slug)) return reply(400, {error:'slug'});
    await query('DELETE FROM simo_private.links WHERE slug=$1', [slug]);
    return reply(200, {ok:true, slug});
  }
  if (action === 'read') {
    const before = body.before || '9223372036854775807';
    if (!/^[0-9]{1,19}$/.test(String(before))) return reply(400, {error:'cursor'});
    const page = await query(`SELECT seq::text AS cursor,kind,envelope FROM simo_private.visits
       WHERE seq < $1::bigint ORDER BY seq DESC LIMIT $2`, [before,LIMIT]);
    return reply(200, {items:page, next:page.length===LIMIT ? page.at(-1).cursor : null});
  }
  // An unauthenticated writer can never replace a historical import or a deletion marker.
  const values = rows.map(r=>({slot:r.key, revision:r.rev, envelope:JSON.stringify(r.envelope)}));
  await query(`INSERT INTO simo_private.visits(kind,slot,revision,envelope)
      SELECT $1, x.slot, x.revision, x.envelope FROM jsonb_to_recordset($2::jsonb)
      AS x(slot text,revision bigint,envelope text)
      ON CONFLICT (kind,slot) DO UPDATE SET revision=EXCLUDED.revision,envelope=EXCLUDED.envelope
      WHERE visits.revision < EXCLUDED.revision`, [action,JSON.stringify(values)]);
  return reply(200,{ok:true});
}

module.exports = async (req,res) => {
  try { return await handle(req,res); }
  catch { return res.status(503).json({error:'temporarily_unavailable'}); }
};
