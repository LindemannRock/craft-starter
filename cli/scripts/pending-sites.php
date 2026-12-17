<?php

declare(strict_types=1);

// The committed pending manifest travels with a clone. Validate all sites
// before booting Craft or writing any settings.
$plan = json_decode(file_get_contents(getcwd() . '/.craft-starter.json'), true, flags: JSON_THROW_ON_ERROR);
$sitesConfig = $plan['sites'] ?? [];
if (($plan['status'] ?? null) !== 'pending' || ($plan['stage'] ?? null) === 'preparing'
    || !is_array($sitesConfig) || !array_is_list($sitesConfig) || !$sitesConfig) {
    throw new RuntimeException('Restore the pending setup manifest and site list.');
}
foreach ($sitesConfig as $site) {
    if (empty($site['handle']) || empty($site['language'])) {
        throw new RuntimeException('Incomplete site data in the setup manifest.');
    }
}
return $sitesConfig;
