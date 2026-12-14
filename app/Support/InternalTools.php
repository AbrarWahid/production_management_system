<?php

namespace App\Support;

use App\Models\User;

/**
 * Internal developer tooling (design system gallery). Never available in production.
 */
class InternalTools
{
    public const ENVIRONMENTS = ['local', 'testing', 'e2e'];

    public const ROLES = [
        User::ROLE_STAFF_DPB, User::ROLE_KETUA_DPB,
        User::ROLE_STAFF_PPC, User::ROLE_KETUA_PPC,
        User::ROLE_STAFF_LOGISTIK, User::ROLE_KETUA_LOGISTIK,
        User::ROLE_STAFF_FINANCE, User::ROLE_KETUA_FINANCE,
    ];

    public static function enabled(): bool
    {
        return app()->environment(self::ENVIRONMENTS);
    }
}
