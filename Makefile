.PHONY: build test lint serve clean

WASM_OUT = docs/main.wasm
WASM_EXEC = docs/wasm_exec.js
GO_WASM_SRC = ./cmd/wasm/
PORT ?= 8080

# Optional local overrides (e.g. `PORT = 9090`), not checked into git.
-include Makefile.local

build: clean
	@mkdir -p docs
	GOOS=js GOARCH=wasm go build -o $(WASM_OUT) $(GO_WASM_SRC)
	@if [ -f "$$(go env GOROOT)/lib/wasm/wasm_exec.js" ]; then \
		cp "$$(go env GOROOT)/lib/wasm/wasm_exec.js" $(WASM_EXEC); \
	else \
		cp "$$(go env GOROOT)/misc/wasm/wasm_exec.js" $(WASM_EXEC); \
	fi
	@[ -f web/index.html ] && cp web/index.html docs/ || true
	@[ -f web/sw.js ] && cp web/sw.js docs/ || true
	@[ -d web/css ] && find web/css -name '*.css' | head -1 > /dev/null 2>&1 && cp -r web/css docs/ || true
	@[ -d web/js ] && find web/js -name '*.js' | head -1 > /dev/null 2>&1 && cp -r web/js docs/ || true

test: build
	@go test -race -count=1 ./internal/...
	@python3 scripts/verify_site.py

lint:
	@if command -v golangci-lint >/dev/null 2>&1; then \
		golangci-lint run ./internal/... && GOOS=js GOARCH=wasm golangci-lint run ./...; \
	else \
		go vet ./internal/... && GOOS=js GOARCH=wasm go vet ./...; \
	fi

serve: build
	@echo "Serving at http://localhost:$(PORT)"
	python3 -m http.server $(PORT) --directory docs

clean:
	rm -rf docs/*
