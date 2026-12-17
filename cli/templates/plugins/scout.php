<?php

// Add project-specific Scout indices before enabling search in templates.
// Keep service credentials in the environment.
return [
    'application_id' => '$ALGOLIA_APPLICATION_ID',
    'admin_api_key' => '$ALGOLIA_ADMIN_API_KEY',
    'search_api_key' => '$ALGOLIA_SEARCH_API_KEY',
    'indices' => [],
];
