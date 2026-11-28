#!/usr/bin/env node
'use strict';

// Pure local adapter: GitHub-API-shaped (fake) PR data -> pr-doc-guard fixture.
// This file never calls the network or the GitHub API; it only reshapes objects.
// Usage as a library: const { toFixture } = require('./scripts/fixture-from-api-shape');
// Usage as a CLI: node scripts/fixture-from-api-shape.js --input <api-shape.json> [--output <fixture.json> | --json]

const fs = require('fs');
const path = require('path');

function usage() {
  return [
    'Usage: node scripts/fixture-from-api-shape.js --input <api-shape.json> [options]',
    '',
    'Options:',
    '  --input <path>   fake GitHub API-shaped JSON (pr, changedFiles[], docContents{})',
    '  --output <path>  write converted fixture JSON to this file',
    '  --json           print converted fixture JSON to stdout',
    '  --help           show this help',
    '',
    'No network calls. Input is a local file with fake API-shaped data.',
  ].join('\n');
}

function normalizePath(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

// Pure conversion. Does not mutate its argument and performs no I/O.
function toFixture(shape) {
  if (!shape || typeof shape !== 'object' || Array.isArray(shape)) {
    throw new Error('api-shape must be a JSON object');
  }
  const rawFiles = shape.changedFiles === undefined
    ? (Array.isArray(shape.files) ? shape.files : [])
    : shape.changedFiles;
  if (!Array.isArray(rawFiles)) {
    throw new Error('api-shape.changedFiles must be an array');
  }
  const rawDocs = shape.docContents === undefined ? {} : shape.docContents;
  if (!rawDocs || typeof rawDocs !== 'object' || Array.isArray(rawDocs)) {
    throw new Error('api-shape.docContents must be an object');
  }

  const changedFiles = rawFiles.map((file, i) => {
    if (!file || typeof file !== 'object' || Array.isArray(file)) {
      throw new Error(`api-shape.changedFiles[${i}] must be an object`);
    }
    const name = file.filename === undefined ? file.path : file.filename;
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error(`api-shape.changedFiles[${i}].filename must be a non-empty string`);
    }
    return {
      path: normalizePath(name),
      status: typeof file.status === 'string' && file.status ? file.status : 'modified',
      patch: file.patch === undefined || file.patch === null ? '' : String(file.patch),
    };
  });

  const docs = {};
  for (const [rawPath, rawValue] of Object.entries(rawDocs)) {
    const content = typeof rawValue === 'string'
      ? rawValue
      : (rawValue && typeof rawValue === 'object' && typeof rawValue.content === 'string'
        ? rawValue.content
        : '');
    docs[normalizePath(rawPath)] = { content };
  }

  const pr = shape.pr && typeof shape.pr === 'object' && !Array.isArray(shape.pr) ? shape.pr : {};
  return {
    schemaVersion: 1,
    pr: { ...pr },
    docs,
    changedFiles,
  };
}

function main() {
  let input = '';
  let output = '';
  let printJson = false;
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--json') { printJson = true; continue; }
    if (key === '--help' || key === '-h') { process.stdout.write(usage() + '\n'); return 0; }
    const value = argv[++i];
    if (value === undefined) throw new Error(`missing value for ${key}`);
    if (key === '--input') input = value;
    else if (key === '--output') output = value;
    else throw new Error(`unknown option: ${key}`);
  }
  if (!input) throw new Error(`--input is required\n${usage()}`);

  const shape = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
  const fixture = toFixture(shape);
  if (output) {
    const abs = path.resolve(output);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(fixture, null, 2) + '\n', 'utf8');
  }
  if (printJson || !output) {
    process.stdout.write(JSON.stringify(fixture, null, 2) + '\n');
  }
  return 0;
}

if (require.main === module) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`[fixture-from-api-shape] ${err && err.message ? err.message : String(err)}`);
    process.exitCode = 2;
  }
}

module.exports = { toFixture, normalizePath };
