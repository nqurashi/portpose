#!/usr/bin/env node
/**
 * Writes out/version.json after `next build`: release version, Git commit, build
 * time and the version of every profile record. Served with no-cache so a live
 * check can confirm exactly which commit and rule versions are deployed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'out');
if (!fs.existsSync(out)) throw new Error('out/ not found: run next build first');

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

function git(args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const commit = process.env.RELEASE_COMMIT ?? git(['rev-parse', 'HEAD']);
const dirty = git(['status', '--porcelain']);
const tag = process.env.RELEASE_TAG ?? git(['describe', '--tags', '--exact-match', 'HEAD']);

const profiles = {};
for (const f of fs.readdirSync(path.join(root, 'profiles')).filter((n) => n.endsWith('.json')).sort()) {
  const p = JSON.parse(fs.readFileSync(path.join(root, 'profiles', f), 'utf8'));
  profiles[p.id] = p.version;
}

const info = {
  name: pkg.name,
  version: pkg.version,
  tag: tag || null,
  commit: commit || null,
  dirty: Boolean(dirty),
  builtAt: process.env.SOURCE_DATE_EPOCH
    ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
    : new Date().toISOString(),
  profiles,
};
fs.writeFileSync(path.join(out, 'version.json'), `${JSON.stringify(info, null, 2)}\n`);
console.log(`version.json: ${info.version} ${info.commit?.slice(0, 7) ?? 'no-commit'}${info.dirty ? ' (dirty)' : ''}`);
