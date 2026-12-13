import fs from 'node:fs';
import path from 'node:path';

/*
 * Phase 9 · Checkpoint 12L — E2E storage isolation guard (fail-closed).
 * Every E2E run (keyed by its port) gets its own public-disk root under ALLOWED_BASE; the Laravel server receives it
 * through FILESYSTEM_PUBLIC_ROOT. Nothing is written or cleaned before the canonical path is proven to be inside
 * ALLOWED_BASE and disjoint from the development public disk.
 */
const ROOT = path.resolve(import.meta.dirname, '../../..');
export const ALLOWED_BASE = path.join(ROOT, 'storage/framework/testing/e2e-storage');
export const DEV_PUBLIC_ROOT = path.join(ROOT, 'storage/app/public');

const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep);

function canonicalBase() {
    fs.mkdirSync(ALLOWED_BASE, { recursive: true });
    for (let p = ALLOWED_BASE; inside(p, ROOT) && p !== ROOT; p = path.dirname(p)) {
        if (fs.lstatSync(p).isSymbolicLink()) throw new Error(`E2E storage: ${p} is a symlink; refusing.`);
    }

    return fs.realpathSync(ALLOWED_BASE);
}

/** Returns the canonical root after proving it is safe; throws (before any write inside it) otherwise. */
export function verifyStorageRoot(root, { create = false } = {}) {
    if (typeof root !== 'string' || !path.isAbsolute(root) || root.split(path.sep).includes('..')) {
        throw new Error(`E2E storage: root must be an absolute path without "..": ${root}`);
    }
    const base = canonicalBase();
    const lexical = path.resolve(root);
    if (!inside(lexical, ALLOWED_BASE) || lexical === ALLOWED_BASE) {
        throw new Error(`E2E storage: ${root} is outside ${ALLOWED_BASE}; refusing.`);
    }
    if (fs.existsSync(lexical) && fs.lstatSync(lexical).isSymbolicLink()) {
        throw new Error(`E2E storage: ${root} is a symlink; refusing.`);
    }
    if (create) fs.mkdirSync(lexical, { recursive: true });
    if (!fs.existsSync(lexical)) throw new Error(`E2E storage: ${root} cannot be resolved.`);
    const real = fs.realpathSync(lexical);
    const dev = fs.existsSync(DEV_PUBLIC_ROOT) ? fs.realpathSync(DEV_PUBLIC_ROOT) : DEV_PUBLIC_ROOT;
    if (!inside(real, base) || real === base || inside(real, dev) || inside(dev, real)) {
        throw new Error(`E2E storage: ${root} resolves to ${real}, not an isolated test root; refusing.`);
    }

    return real;
}

/** Per-run root: one directory per E2E port so parallel runs never share or clean each other's files. */
export const e2eStorageRoot = (port) => path.join(ALLOWED_BASE, `run-${port}`);

/** Empties ONLY a verified test root (re-verified after recreation). */
export function resetStorageRoot(root) {
    const real = verifyStorageRoot(root, { create: true });
    fs.rmSync(real, { recursive: true, force: true });
    fs.mkdirSync(real);

    return verifyStorageRoot(root);
}
