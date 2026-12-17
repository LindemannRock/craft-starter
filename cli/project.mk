# Project-specific Make targets can be added below.
.DEFAULT_GOAL := help
starter_cli := node_modules/@lindemannrock/craft-cli/commands.mk
# A partial npm install may leave rules in place without their dependencies.
starter_ready := $(shell node -e "try { const r=require('module').createRequire(require('path').resolve('$(starter_cli)')); for (const name of Object.keys(r('./package.json').dependencies)) r.resolve(name); r.resolve('./scripts/prepare-install.mjs'); r.resolve('./commands.mk'); console.log('yes'); } catch {}")
ifeq ($(starter_ready),yes)
include $(starter_cli)
else
starter_spec := $(shell node -e "const spec=require('./package.json').devDependencies?.['@lindemannrock/craft-cli']; if (/^(?:[0-9]+[.][0-9]+[.][0-9]+(?:-[a-zA-Z0-9.-]+)?|file:[.]craft-starter\/[a-zA-Z0-9_.-]+[.]tgz)$$/.test(spec)) console.log(spec)")
ifeq ($(starter_spec),)
$(error Pin @lindemannrock/craft-cli to an exact version or a local .craft-starter archive in package.json)
endif
starter_package := $(if $(filter file:%,$(starter_spec)),file:$(CURDIR)/$(patsubst file:%,%,$(starter_spec)),@lindemannrock/craft-cli@$(starter_spec))
# Keep npm away from any incomplete local binary, then run in the real project.
define starter_bootstrap
@set -e; project="$$PWD"; tmp=$$(mktemp -d); trap 'rm -rf "$$tmp"' EXIT; \
cd "$$tmp"; npm exec --yes --package="$(starter_package)" -- sh -c 'bin=$$(command -v craft-cli); cd "$$1"; exec "$$bin" "$$2"' sh "$$project" "$@"
endef
Makefile: ;
.PHONY: help
help:
	$(starter_bootstrap)
%:
	$(starter_bootstrap)
endif
