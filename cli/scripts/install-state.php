<?php

declare(strict_types=1);

use CraftCms\Cms\Console\Kernel as CraftConsoleKernel;
use CraftCms\Cms\ProjectConfig\ProjectConfig;
use Illuminate\Contracts\Console\Kernel;

// Only an empty database can enter unattended installation. A failed boot,
// unreadable schema or partially populated database needs human review.
ob_start();
try {
    $root = getcwd();
    if ($argv[1] === '6') {
        require $root . '/vendor/autoload.php';
        $app = require $root . '/bootstrap/app.php';
        $app->singleton(Kernel::class, CraftConsoleKernel::class);
        $app->make(Kernel::class)->bootstrap();
        $tables = $app->make('db')->connection()->getSchemaBuilder()->getTableListing();
        $schema = $tables ? $app->make(ProjectConfig::class)->get('system.schemaVersion') : null;
    } else {
        require $root . '/bootstrap.php';
        $app = require CRAFT_VENDOR_PATH . '/craftcms/cms/bootstrap/console.php';
        $tables = $app->getDb()->getSchema()->getTableNames();
        $schema = $tables ? $app->getProjectConfig()->get('system.schemaVersion') : null;
    }
    $state = $tables === [] ? 'empty' : (preg_match('/^\d+\.\d+/', (string)$schema) ? 'installed' : 'unknown');
} catch (Throwable) {
    $state = 'unknown';
}
ob_end_clean();
echo PHP_EOL . 'CRAFT_INSTALL_STATE=' . $state . PHP_EOL;
