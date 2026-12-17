<?php

declare(strict_types=1);

use CraftCms\Cms\Console\Kernel as CraftConsoleKernel;
use CraftCms\Cms\ProjectConfig\ProjectConfig;
use Illuminate\Contracts\Console\Kernel;

// Run in the web container. Only return booleans and version metadata.
// Framework output and exception messages can include credentials.
$root = getcwd();
$major = (int)$argv[1];
$result = ['php' => PHP_VERSION];
$result['port'] = (int)$argv[2];
if ($result['port'] < 1 || $result['port'] > 65535) exit(1);
foreach (array_slice($argv, 3) as $dir) {
    $parent = $dir;
    while (!file_exists($parent) && dirname($parent) !== $parent) {
        $parent = dirname($parent);
    }
    $result['writable'][$dir] = is_dir($parent) && is_writable($parent) && is_executable($parent);
}

$socket = @fsockopen('127.0.0.1', $result['port'], $errno, $error, 1);
$result['vite'] = 'offline';
if ($socket) {
    stream_set_timeout($socket, 2);
    fwrite($socket, "GET /@vite/client HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n\r\n");
    $response = (string)stream_get_contents($socket, 4096);
    $result['vite'] = preg_match('~^HTTP/\S+ 200 ~', $response) &&
        stripos($response, 'javascript') !== false ? 'ready' : 'unexpected';
    fclose($socket);
}

ob_start();
try {
    $result['stage'] = 'bootstrap';
    if ($major === 6) {
        require $root . '/vendor/autoload.php';
        $app = require $root . '/bootstrap/app.php';
        $app->singleton(Kernel::class, CraftConsoleKernel::class);
        $app->make(Kernel::class)->bootstrap();
        $result['stage'] = 'database';
        $db = $app->make('db')->connection();
        $driver = $db->getDriverName();
        $version = $db->selectOne('SELECT VERSION() AS version')->version;
        $result['database'] = true;
        $result['stage'] = 'config';
        $config = $app->make(ProjectConfig::class);
    } else {
        require $root . '/bootstrap.php';
        $app = require CRAFT_VENDOR_PATH . '/craftcms/cms/bootstrap/console.php';
        $result['stage'] = 'database';
        $db = $app->getDb();
        $driver = $db->getDriverName();
        $version = $db->createCommand('SELECT VERSION()')->queryScalar();
        $result['database'] = true;
        $result['stage'] = 'config';
        $config = $app->getProjectConfig();
    }
    if (preg_match('/\d+\.\d+(?:\.\d+)?/', (string)$version, $match)) {
        $result['engine'] = $driver === 'pgsql' ? 'PostgreSQL' : (stripos($version, 'mariadb') !== false ? 'MariaDB' : 'MySQL');
        $result['dbVersion'] = $match[0];
    }
    $result['schema'] = $config->get('system.schemaVersion');
    // areChangesPending() may write missing YAML. Compare in memory instead.
    if ($major === 6 && $config->getDoesExternalConfigExist()) {
        $result['different'] = (bool)array_filter($config->getPendingChanges());
    } elseif ($major === 5 && $config->getDoesExternalConfigExist()) {
        $loaded = $config->get();
        $external = $config->get(null, true);
        unset($loaded['imports'], $external['imports']);
        $flatLoaded = $flatExternal = [];
        \craft\helpers\ProjectConfig::flattenConfigArray($loaded, '', $flatLoaded);
        \craft\helpers\ProjectConfig::flattenConfigArray($external, '', $flatExternal);
        ksort($flatLoaded);
        ksort($flatExternal);
        $result['different'] = $flatLoaded !== $flatExternal;
    }
    $result['stage'] = 'complete';
} catch (Throwable) {
    // Report only the failed stage.
}
ob_end_clean();
echo PHP_EOL . 'CRAFT_DOCTOR=' . json_encode($result, JSON_THROW_ON_ERROR) . PHP_EOL;
