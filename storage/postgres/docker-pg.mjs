#!/usr/bin/env node
// Manage an isolated local Docker PostgreSQL 16 test container bound strictly
// to 127.0.0.1:55432. Never touches production or cloud databases.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const CONTAINER_NAME = process.env.LOKA_PG_CONTAINER || 'loka-exchange-pg-test';
export const PG_IMAGE = process.env.LOKA_PG_IMAGE || 'postgres:16-alpine';
export const PG_PORT = Number(process.env.LOKA_PG_PORT || 55432);
export const PG_USER = process.env.LOKA_PG_USER || 'loka_test';
export const PG_PASSWORD = process.env.LOKA_PG_PASSWORD || 'loka_test_local_only';
export const PG_DB = process.env.LOKA_PG_DB || 'loka_exchange_test';

function docker(args, opts = {}) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

export function isRunning() {
  try {
    const state = docker(['inspect', '-f', '{{.State.Running}}', CONTAINER_NAME]);
    return state === 'true';
  } catch {
    return false;
  }
}

export function containerExists() {
  try {
    docker(['inspect', CONTAINER_NAME]);
    return true;
  } catch {
    return false;
  }
}

export function ensureUp({ persistent = process.env.LOKA_PG_PERSISTENT === '1' } = {}) {
  if (!containerExists()) {
    const storageMount = persistent
      ? ['-v', `${CONTAINER_NAME}-data:/var/lib/postgresql/data`]
      : ['--tmpfs', '/var/lib/postgresql/data:rw'];
    docker([
      'run', '-d',
      '--name', CONTAINER_NAME,
      '-p', `127.0.0.1:${PG_PORT}:5432`,
      '-e', `POSTGRES_USER=${PG_USER}`,
      '-e', `POSTGRES_PASSWORD=${PG_PASSWORD}`,
      '-e', `POSTGRES_DB=${PG_DB}`,
      ...storageMount,
      PG_IMAGE,
      '-c', 'shared_buffers=128MB',
      '-c', 'log_min_duration_statement=500',
    ]);
  } else if (!isRunning()) {
    docker(['start', CONTAINER_NAME]);
  }

  // Wait until pg_isready succeeds
  for (let i = 0; i < 40; i++) {
    try {
      docker(['exec', CONTAINER_NAME, 'pg_isready', '-U', PG_USER, '-d', PG_DB]);
      return {
        container: CONTAINER_NAME,
        url: `postgresql://${PG_USER}:${PG_PASSWORD}@127.0.0.1:${PG_PORT}/${PG_DB}`,
        maskedUrl: `postgresql://${PG_USER}:***@127.0.0.1:${PG_PORT}/${PG_DB}`,
      };
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
  throw new Error(`Timed out waiting for ${CONTAINER_NAME} to accept connections.`);
}

export function ensureDatabase(dbName) {
  if (!/^[a-z][a-z0-9_]{1,50}_(test|drill|local)$/.test(dbName)) {
    throw new Error(`Refusing non-test database name: ${dbName}`);
  }
  const exists = docker([
    'exec', CONTAINER_NAME, 'psql', '-U', PG_USER, '-d', 'postgres', '-tAc',
    `SELECT 1 FROM pg_database WHERE datname='${dbName}'`,
  ]);
  if (exists !== '1') {
    docker([
      'exec', CONTAINER_NAME, 'psql', '-U', PG_USER, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c',
      `CREATE DATABASE "${dbName}" OWNER "${PG_USER}";`,
    ]);
  }
}

export function dropDatabase(dbName) {
  if (!/^[a-z][a-z0-9_]{1,50}_(test|drill|local)$/.test(dbName)) {
    throw new Error(`Refusing to drop non-test database name: ${dbName}`);
  }
  docker([
    'exec', CONTAINER_NAME, 'psql', '-U', PG_USER, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c',
    `DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE);`,
  ]);
}

export function down() {
  if (containerExists()) {
    docker(['rm', '-f', CONTAINER_NAME]);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const cmd = process.argv[2] || 'status';
  if (cmd === 'up') {
    const info = ensureUp();
    console.log(`PostgreSQL test container ready: ${info.container} (${info.maskedUrl})`);
  } else if (cmd === 'down') {
    down();
    console.log(`Removed PostgreSQL test container: ${CONTAINER_NAME}`);
  } else if (cmd === 'status') {
    console.log(JSON.stringify({ container: CONTAINER_NAME, exists: containerExists(), running: isRunning(), port: PG_PORT, db: PG_DB }));
  } else {
    console.error('Usage: node docker-pg.mjs [up|down|status]');
    process.exit(1);
  }
}
