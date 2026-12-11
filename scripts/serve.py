#!/usr/bin/env python3
"""Local development server for Wyrmsheet with built-in Myth-Weavers public sheet fetcher."""

import argparse
import functools
import http.server
import json
import os
import sys
import urllib.parse

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from fetch_mythweavers_sheet import (  # noqa: E402
    MythWeaversFetchError,
    fetch_mythweavers_sheet,
)


class WyrmsheetHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serves static files from docs/ plus GET /api/mythweavers?url=... for public sheet import."""

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/mythweavers" or parsed.path.startswith("/api/mythweavers/"):
            self._handle_mythweavers_proxy(parsed)
            return
        super().do_GET()

    def _handle_mythweavers_proxy(self, parsed):
        target = ""
        if parsed.path.startswith("/api/mythweavers/"):
            target = urllib.parse.unquote(parsed.path[len("/api/mythweavers/") :]).strip("/")
        if not target:
            params = urllib.parse.parse_qs(parsed.query)
            target = (params.get("url") or params.get("id") or [""])[0]

        try:
            sheet_data, meta = fetch_mythweavers_sheet(target)
            tmpl_path = (meta.get("template_path") or "").lower()
            tmpl_name = meta.get("template_name") or tmpl_path
            if tmpl_path and tmpl_path != "dnd5e":
                raise MythWeaversFetchError(
                    f"Unsupported Myth-Weavers sheet template '{tmpl_name}' "
                    "(Wyrmsheet supports Dungeons & Dragons 5e sheets).",
                    422,
                )
        except MythWeaversFetchError as exc:
            self._send_json(exc.status_code, {"error": str(exc)})
            return
        except Exception as exc:  # pragma: no cover
            self._send_json(500, {"error": f"Unexpected error fetching sheet: {exc}"})
            return

        self._send_json(200, sheet_data)

    def _send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def main():
    root_default = os.path.join(os.path.dirname(SCRIPT_DIR), "docs")
    parser = argparse.ArgumentParser(description="Serve Wyrmsheet locally.")
    parser.add_argument("--port", "-p", type=int, default=8080, help="Port to listen on (default: 8080)")
    parser.add_argument("--bind", "-b", default="0.0.0.0", help="Address to bind (default: 0.0.0.0)")
    parser.add_argument("--directory", "-d", default=root_default, help="Directory to serve (default: docs/)")
    args = parser.parse_args()

    handler_cls = functools.partial(WyrmsheetHTTPRequestHandler, directory=args.directory)
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer((args.bind, args.port), handler_cls) as httpd:
        print(f"Serving Wyrmsheet at http://localhost:{args.port} (directory: {args.directory})")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down.")


if __name__ == "__main__":
    main()
