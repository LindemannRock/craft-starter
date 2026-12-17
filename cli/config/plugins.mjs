/**
 * Plugin registry — composer packages, Craft plugin handles, and config file names.
 *
 * - CORE_REQUIRE / CORE_REQUIRE_DEV: always installed, never prompted
 * - CORE_PLUGIN_HANDLES: always activated via `php craft plugin/install`
 * - LR_PLUGINS / THIRD_PARTY_PLUGINS: user-selectable via the CLI
 * - HOSTING_OPTIONS: user-selectable hosting provider
 *
 * To add a new plugin: add an entry here and (if it needs config) drop a PHP
 * file in cli/templates/plugins/{name}.php. Plugins using `geoEnv` must also
 * declare their exact supported locations in cli/config/geo-locations.mjs.
 *
 * @copyright 2026 LindemannRock
 * @license MIT
 */

import { SOURCE_CHECKOUT } from '../paths.mjs';
import { projectPlugins } from './project.mjs';
import { DEFAULT_CRAFT_PROFILE, composerConfigForCraftProfile } from './craft-profiles.mjs';

// Compatibility exports for registry maintenance scripts. Project generation
// reads these values from the selected Craft profile directly.
const defaultComposer = composerConfigForCraftProfile(DEFAULT_CRAFT_PROFILE);
export const CORE_REQUIRE = defaultComposer.require;
export const CORE_REQUIRE_DEV = defaultComposer.requireDev;

// Craft plugin handles always activated after install
export const CORE_PLUGIN_HANDLES = DEFAULT_CRAFT_PROFILE.plugins.coreHandles;

// Optional: Redis cache package — only added when user opts in
export const REDIS_PACKAGE = DEFAULT_CRAFT_PROFILE.composer.redis;

// -----------------------------------------------------------------------------
// LindemannRock plugins
// -----------------------------------------------------------------------------

export const LR_PLUGINS = [
	{
		value: 'lindemannrock/craft-code-highlighter',
		handle: 'code-highlighter',
		version: '^5.8.1',
		label: 'Code Highlighter',
		hint: 'Syntax highlighting (Prism.js)',
		config: null,
	},
	{
		value: 'lindemannrock/craft-component-manager',
		handle: 'component-manager',
		version: '^5.7.1',
		label: 'Component Manager',
		hint: 'Advanced component management',
		config: null,
	},
	{
		value: 'lindemannrock/craft-formie-paragraph-field',
		handle: 'formie-paragraph-field',
		version: '^4.0.0',
		label: 'Formie Paragraph',
		hint: 'Multi-line paragraph field for Formie',
		config: null,
	},
	{
		value: 'lindemannrock/craft-formie-rating-field',
		handle: 'formie-rating-field',
		version: '^4.0.1',
		label: 'Formie Rating',
		hint: 'Star/emoji/numeric rating for Formie',
		config: null,
	},
	{
		value: 'lindemannrock/craft-formie-rest-api',
		handle: 'formie-rest-api',
		version: '^4.0.1',
		label: 'Formie REST API',
		hint: 'REST + GraphQL API for Formie',
		config: null,
	},
	{
		value: 'lindemannrock/craft-formie-sms',
		handle: 'formie-sms',
		version: '^4.0.1',
		label: 'Formie SMS',
		hint: 'SMS notifications for Formie',
		config: null,
	},
	{
		value: 'lindemannrock/craft-icon-manager',
		handle: 'icon-manager',
		version: '^5.18.0',
		label: 'Icon Manager',
		hint: 'SVG + icon font management',
		config: null,
	},
	{
		value: 'lindemannrock/craft-logging-library',
		handle: 'logging-library',
		version: '^5.21.2',
		label: 'Logging Library',
		hint: 'Centralized logging',
		config: 'logging-library.php',
	},
	{
		value: 'lindemannrock/craft-redirect-manager',
		handle: 'redirect-manager',
		version: '^5.43.0',
		label: 'Redirect Manager',
		hint: 'Auto-redirects + analytics',
		config: 'redirect-manager.php',
		ipSaltEnv: 'REDIRECT_MANAGER_IP_SALT',
		geoEnv: {
			country: 'REDIRECT_MANAGER_DEFAULT_COUNTRY',
			city: 'REDIRECT_MANAGER_DEFAULT_CITY',
		},
	},
	{
		value: 'lindemannrock/craft-report-manager',
		handle: 'report-manager',
		version: '^5.6.5',
		label: 'Report Manager',
		hint: 'Report generation + analytics',
		config: null,
	},
	{
		value: 'lindemannrock/craft-search-manager',
		handle: 'search-manager',
		version: '^5.57.1',
		label: 'Search Manager',
		hint: 'Search analytics + synonyms',
		config: null,
		ipSaltEnv: 'SEARCH_MANAGER_IP_SALT',
		geoEnv: {
			country: 'SEARCH_MANAGER_DEFAULT_COUNTRY',
			city: 'SEARCH_MANAGER_DEFAULT_CITY',
		},
		editions: [
			{ value: 'standard', label: 'Standard' },
			{ value: 'pro', label: 'Pro' },
		],
		defaultEdition: 'standard',
	},
	{
		value: 'lindemannrock/craft-shortlink-manager',
		handle: 'shortlink-manager',
		version: '^5.30.1',
		label: 'Shortlink Manager',
		hint: 'Short links + QR codes',
		config: 'shortlink-manager.php',
		ipSaltEnv: 'SHORTLINK_MANAGER_IP_SALT',
		geoEnv: {
			country: 'SHORTLINK_MANAGER_DEFAULT_COUNTRY',
			city: 'SHORTLINK_MANAGER_DEFAULT_CITY',
		},
	},
	{
		value: 'lindemannrock/craft-smartlink-manager',
		handle: 'smartlink-manager',
		version: '^5.39.1',
		label: 'Smartlink Manager',
		hint: 'Device-aware smart links',
		config: null,
		ipSaltEnv: 'SMARTLINK_MANAGER_IP_SALT',
		geoEnv: {
			country: 'SMARTLINK_MANAGER_DEFAULT_COUNTRY',
			city: 'SMARTLINK_MANAGER_DEFAULT_CITY',
		},
	},
	{
		value: 'lindemannrock/craft-sms-manager',
		handle: 'sms-manager',
		version: '^5.19.1',
		label: 'SMS Manager',
		hint: 'SMS gateway (multi-provider)',
		config: null,
	},
	{
		value: 'lindemannrock/craft-translation-manager',
		handle: 'translation-manager',
		version: '^5.37.1',
		label: 'Translation Manager',
		hint: 'Translation management',
		config: 'translation-manager.php',
	},
];

// -----------------------------------------------------------------------------
// Third-party plugins
// -----------------------------------------------------------------------------

export const THIRD_PARTY_PLUGINS = [
	{
		value: 'putyourlightson/craft-cloudflare',
		handle: 'cloudflare',
		version: '^3.2.0',
		label: 'Cloudflare',
		hint: 'Purge Cloudflare cache from Craft',
		config: null,
	},
	{
		value: 'craftcms/commerce',
		handle: 'commerce',
		version: '^5.7.10',
		label: 'Commerce',
		hint: 'E-commerce platform',
		config: null,
		editions: [
			{ value: 'pro', label: 'Pro' },
			{ value: 'enterprise', label: 'Enterprise' },
		],
		defaultEdition: 'pro',
	},
	{
		value: 'mmikkel/cp-clearcache',
		handle: 'cp-clearcache',
		version: '^2.0.1',
		label: 'CP Clear Cache',
		hint: 'Clear cache from CP toolbar',
		config: null,
	},
	{
		value: 'putyourlightson/craft-datastar',
		handle: 'datastar',
		version: '^1.0.5',
		label: 'Datastar',
		hint: 'A reactive hypermedia framework for Craft.',
		config: null,
	},
	{
		value: 'verbb/expanded-singles',
		handle: 'expanded-singles',
		version: '^3.1.0',
		label: 'Expanded Singles',
		hint: 'Singles as sidebar links',
		config: null,
	},
	{
		value: 'verbb/formie',
		handle: 'formie',
		version: '^4.5.0',
		label: 'Formie',
		hint: 'Form builder',
		config: 'formie.php',
	},
	{
		value: 'solspace/craft-freeform',
		handle: 'freeform',
		version: '^5.19.7',
		label: 'Freeform',
		hint: 'Form builder',
		config: null,
		editions: [
			{ value: 'express', label: 'Express' },
			{ value: 'lite', label: 'Lite' },
			{ value: 'pro', label: 'Pro' },
		],
		defaultEdition: 'express',
	},
	{
		value: 'spacecatninja/imager-x',
		handle: 'imager-x',
		version: '^6.3.0',
		label: 'Imager X',
		hint: 'Image transforms',
		config: 'imager-x.php',
		editions: [
			{ value: 'lite', label: 'Lite' },
			{ value: 'pro', label: 'Pro' },
		],
		defaultEdition: 'lite',
	},
	{
		value: 'verbb/navigation',
		handle: 'navigation',
		version: '^4.3.0',
		label: 'Navigation',
		hint: 'Navigation management',
		config: null,
	},
	{
		value: 'craftcms/postmark',
		handle: 'postmark',
		version: '^3.2.0',
		label: 'Postmark',
		hint: 'Email transport',
		config: null,
	},
	{
		value: 'studioespresso/craft-scout',
		handle: 'scout',
		version: '^6.0.0',
		label: 'Scout',
		hint: 'Search indexing (Algolia, Elasticsearch, etc.)',
		config: 'scout.php',
		editions: [
			{ value: 'standard', label: 'Standard' },
			{ value: 'pro', label: 'Pro' },
		],
		defaultEdition: 'standard',
	},
	{
		value: 'nystudio107/craft-seomatic',
		handle: 'seomatic',
		version: '^5.1.25',
		label: 'SEOmatic',
		hint: 'SEO management',
		config: 'seomatic.php',
	},
	{
		value: 'putyourlightson/craft-sprig',
		handle: 'sprig',
		version: '^3.7.3',
		label: 'Sprig',
		hint: 'Reactive Twig components',
		config: null,
	},
];

// -----------------------------------------------------------------------------
// Hosting providers
// -----------------------------------------------------------------------------

export const HOSTING_OPTIONS = [
	{
		value: 'servd',
		label: 'Servd',
		hint: 'Craft CMS hosting',
		packages: [{ name: 'servd/craft-asset-storage', version: '^4.2.11', handle: 'servd-asset-storage' }],
	},
	{
		value: 'craft-cloud',
		label: 'Craft Cloud',
		hint: 'Official Craft hosting',
		packages: [{ name: 'craftcms/cloud', version: '^3.13.0', handle: null }],
	},
	{
		value: 'none',
		label: 'None / Self-hosted',
		hint: 'No hosting plugin',
		packages: [],
		craft: { 5: {}, 6: {} },
	},
];

if (!SOURCE_CHECKOUT) {
	const plugins = projectPlugins([...LR_PLUGINS, ...THIRD_PARTY_PLUGINS]);
	LR_PLUGINS.length = 0;
	THIRD_PARTY_PLUGINS.length = 0;
	for (const plugin of plugins) {
		const list = plugin.value.startsWith('lindemannrock/') ? LR_PLUGINS : THIRD_PARTY_PLUGINS;
		list.push(plugin);
	}
}
