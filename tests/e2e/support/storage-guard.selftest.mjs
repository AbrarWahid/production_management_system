// Phase 9 · Checkpoint 12L — self-test of the fail-closed E2E storage guard (S5 invalid configuration, S6 parallel runs).
// Run: node tests/e2e/support/storage-guard.selftest.mjs   (touches only storage/framework/testing/e2e-storage/selftest-*)
import fs from 'node:fs';
import path from 'node:path';
import { ALLOWED_BASE, DEV_PUBLIC_ROOT, e2eStorageRoot, resetStorageRoot, verifyStorageRoot } from './storage-guard.mjs';

const results = [];
const expectRefusal = (name, fn) => {
    try {
        fn();
        results.push({ name, pass: false, detail: 'accepted' });
    } catch (e) {
        results.push({ name, pass: true, detail: e.message.slice(0, 110) });
    }
};
const snapshot = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).sort().join('|') : '(none)';
const devBefore = snapshot(DEV_PUBLIC_ROOT);

expectRefusal('S5a root = development public disk', () => verifyStorageRoot(DEV_PUBLIC_ROOT, { create: true }));
expectRefusal('S5b root inside development public disk', () => verifyStorageRoot(path.join(DEV_PUBLIC_ROOT, 'inquiries'), { create: true }));
expectRefusal('S5c relative / traversal path', () => verifyStorageRoot(`${ALLOWED_BASE}/../../app/public`, { create: true }));
expectRefusal('S5d path outside the allowed base', () => verifyStorageRoot('/tmp/pms-e2e-elsewhere', { create: true }));
expectRefusal('S5e allowed base itself', () => resetStorageRoot(ALLOWED_BASE));
const link = path.join(ALLOWED_BASE, 'selftest-symlink-to-dev');
fs.mkdirSync(ALLOWED_BASE, { recursive: true });
if (!fs.existsSync(link)) fs.symlinkSync(DEV_PUBLIC_ROOT, link);
expectRefusal('S5f symlink to development inside the allowed base', () => resetStorageRoot(link));
fs.unlinkSync(link); // the symlink created by this test (not its target)
expectRefusal('S5g unresolvable root (not created)', () => verifyStorageRoot(path.join(ALLOWED_BASE, 'selftest-missing')));

// S6: two runs (ports) — resetting one never touches the other.
const a = resetStorageRoot(e2eStorageRoot('selftest-a'));
const b = resetStorageRoot(e2eStorageRoot('selftest-b'));
fs.mkdirSync(path.join(a, 'inquiries'), { recursive: true });
fs.writeFileSync(path.join(a, 'inquiries/a.pdf'), 'a');
fs.mkdirSync(path.join(b, 'inquiries'), { recursive: true });
fs.writeFileSync(path.join(b, 'inquiries/b.pdf'), 'b');
resetStorageRoot(e2eStorageRoot('selftest-a'));
results.push({ name: 'S6 parallel roots are distinct and a reset of run A keeps run B', pass: a !== b && !fs.existsSync(path.join(a, 'inquiries/a.pdf')) && fs.existsSync(path.join(b, 'inquiries/b.pdf')) });
for (const r of [a, b]) fs.rmSync(r, { recursive: true, force: true }); // verified self-test roots only

results.push({ name: 'development public disk listing unchanged', pass: snapshot(DEV_PUBLIC_ROOT) === devBefore });
console.log(JSON.stringify({ passed: `${results.filter((r) => r.pass).length}/${results.length}`, results }, null, 2));
process.exit(results.every((r) => r.pass) ? 0 : 1);
