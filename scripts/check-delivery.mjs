// Run after "npm run build". No network or deployment credentials needed.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import worker from '../worker/index.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const config = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
assert.equal(config.name, 'novshi-website');
assert.equal(config.workers_dev, false, 'Keep the default production hostname off');
assert.equal(config.assets.run_worker_first, true);
assert.equal(config.main, 'worker/index.js');
assert.equal(config.assets.binding, 'ASSETS');

const root = 'https://novshi.co.jp';
const sitemap = read('dist/sitemap-0.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert(locs.length > 0);
const env = { ASSETS: { fetch: req => new Response(req.url) } };
for (const url of [...locs, root + '/about?src=check']) {
  const target = new URL(url);
  assert.equal(target.origin, root);
  assert(!/^\/(partners|proposal)(\/|$)/.test(target.pathname));
  const www = new URL(target);
  www.hostname = 'www.novshi.co.jp';
  const response = await worker.fetch(new Request(www), env);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), target.href);
  const asset = await worker.fetch(new Request(target), env);
  assert.equal(await asset.text(), target.href);
}
const files = readdirSync(new URL('../dist/', import.meta.url), {recursive:true});
const hidden = files.map(f => f.replaceAll('\\','/')).filter(f => /^(partners|proposal)\/.*\.html$/.test(f));
for (const file of hidden) {
  const tags = read('dist/' + file).match(/<meta\b[^>]*>/gi) ?? [];
  assert(tags.some(tag => /name=["']robots["']/i.test(tag) && /\bnoindex\b/i.test(tag)), 'Missing noindex');
}
console.log('Routing OK:', locs.length, 'public pages,', hidden.length, 'excluded pages.');
