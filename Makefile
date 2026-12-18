.DEFAULT_GOAL := help
CLI_VERSION ?= 0.3.0
export CLI_VERSION CLI_SOURCE DEST
.PHONY: help export
help:
	@echo 'make export DEST=../my-project [CLI_VERSION=$(CLI_VERSION)]'
	@echo 'Local package testing: make export DEST=../my-project CLI_SOURCE=../craft-cli/cli'

export:
	@set -eu; \
	if [ -z "$$DEST" ]; then echo 'Choose a new directory with DEST=../my-project' >&2; exit 1; fi; \
	if [ -n "$$CLI_SOURCE" ]; then exec node "$$CLI_SOURCE/export.mjs" "$$DEST"; fi; \
	node -e 'if (!/^[0-9]+\.[0-9]+\.[0-9]+(-[\w.-]+)?$$/.test(process.env.CLI_VERSION)) throw Error("Pin an exact CLI_VERSION")'; \
	project="$$PWD"; tmp=$$(mktemp -d); trap 'rm -rf "$$tmp"' EXIT; \
	cd "$$tmp"; npm exec --yes --package="@lindemannrock/craft-cli@$$CLI_VERSION" -- \
	sh -c 'bin=$$(command -v craft-cli); cd "$$1" && exec "$$bin" export "$$DEST" "$$CLI_VERSION"' sh "$$project"
