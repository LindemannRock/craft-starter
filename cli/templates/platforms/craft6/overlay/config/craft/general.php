<?php

use CraftCms\Cms\Config\GeneralConfig;

return GeneralConfig::create()
    ->aliases([
        '@web' => env('PRIMARY_SITE_URL'),
        '@webroot' => public_path(),
    ])
    ->allowAdminChanges(env('ALLOW_ADMIN_CHANGES', true))
    ->allowUpdates(env('ALLOW_UPDATES', true))
    ->disallowRobots(env('DISALLOW_ROBOTS', false))
    ->routing(['cpTrigger' => env('CP_TRIGGER', 'cms')])
    ->queue(['runAutomatically' => env('RUN_QUEUE_AUTOMATICALLY', true)])
    ->users(['useEmailAsUsername' => true, 'autoLoginAfterAccountActivation' => true])
    ->security(['defaultTokenDuration' => 'P2W', 'preventUserEnumeration' => true])
    ->defaultWeekStartDay(1)
    ->maxRevisions(5)
    ->preloadSingles()
    ->slugs(['limitAutoToAscii' => true])
    ->defaultSearchTermOptions([
        'subLeft' => true,
        'subRight' => true,
    ])
    ->cacheDuration(false)
    ->assets([
        'maxUploadFileSize' => '100M',
        'transformers' => ['craft' => ['generateTransformsBeforePageLoad' => true]],
    ])
    ->images(['transformGifs' => false])
    ->sendPoweredByHeader(false)
    ->cp(['headTags' => [
        ['link', ['rel' => 'stylesheet', 'href' => '/build/assets/cp/cp.css']],
        ['link', ['rel' => 'icon', 'href' => '/build/assets/cp/favicons/favicon.ico']],
        ['link', ['rel' => 'icon', 'type' => 'image/svg+xml', 'sizes' => 'any', 'href' => '/build/assets/cp/favicons/favicon.svg']],
        ['link', ['rel' => 'apple-touch-icon', 'sizes' => '180x180', 'href' => '/build/assets/cp/favicons/apple-touch-icon.svg']],
        ['link', ['rel' => 'mask-icon', 'href' => '/build/assets/cp/favicons/safari-pinned-tab.svg', 'color' => '#e62521']],
    ]]);
