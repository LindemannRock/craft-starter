include cli/commands.mk

.PHONY: export
export: ## Export a client starter to a new directory (DEST=../my-site)
	@node cli/export.mjs "$(DEST)" "$(CLI_VERSION)"
