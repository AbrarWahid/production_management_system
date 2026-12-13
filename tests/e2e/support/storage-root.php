<?php

// Phase 9 · Checkpoint 12L — prints the public-disk root the application resolves under the current environment
// (read-only; used to prove the E2E server writes to the isolated test root).
require __DIR__.'/../../../vendor/autoload.php';
$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
echo realpath(config('filesystems.disks.public.root')) ?: '(unresolvable) '.config('filesystems.disks.public.root');
