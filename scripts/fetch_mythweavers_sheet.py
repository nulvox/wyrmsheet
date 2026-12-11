#!/usr/bin/env python3
"""Fetch a public Myth-Weavers character sheet JSON by sheet URL or sheet ID.

Examples:
    python3 scripts/fetch_mythweavers_sheet.py "https://www.myth-weavers.com/sheets/?id=2530223"
    python3 scripts/fetch_mythweavers_sheet.py 2530223 --out ohm-2530223.mythweavers.json
    python3 scripts/fetch_mythweavers_sheet.py "https://www.myth-weavers.com/sheets/?id=2530223" --stdout
"""

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

MYTHWEAVERS_API_BASE = "https://www.myth-weavers.com/api/sheets"
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0"

RE_VALID_SHEET_ID = re.compile(
    r"^(?:[0-9]+|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$"
)
RE_API_PATH_ID = re.compile(
    r"/api/sheets/([0-9]+|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:/|$)"
)


class MythWeaversFetchError(Exception):
    """Raised when a Myth-Weavers URL/ID is invalid or cannot be fetched."""

    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.status_code = status_code


def parse_mythweavers_id(url_or_id: str) -> str:
    """Extract and validate a Myth-Weavers numeric or UUID sheet ID from a URL or raw ID."""
    raw = (url_or_id or "").strip()
    if not raw:
        raise MythWeaversFetchError("Empty Myth-Weavers sheet URL or ID.", 400)

    if RE_VALID_SHEET_ID.match(raw):
        return raw

    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme and parsed.scheme not in ("http", "https"):
        raise MythWeaversFetchError(f"Unsupported URL scheme: {parsed.scheme}", 400)
    if parsed.netloc and not (
        parsed.netloc == "myth-weavers.com" or parsed.netloc.endswith(".myth-weavers.com")
    ):
        raise MythWeaversFetchError(
            f"URL host '{parsed.netloc}' is not myth-weavers.com.", 400
        )

    # 1. Check query string (?id=2530223 or ?sheetid=2530223)
    query_params = urllib.parse.parse_qs(parsed.query)
    for key in ("id", "sheetid", "sheet_id"):
        if key in query_params and query_params[key]:
            candidate = query_params[key][0].strip()
            if RE_VALID_SHEET_ID.match(candidate):
                return candidate

    # 2. Check URL hash fragment (#id=2530223)
    frag = parsed.fragment.lstrip("#?")
    if frag:
        frag_params = urllib.parse.parse_qs(frag)
        for key in ("id", "sheetid", "sheet_id"):
            if key in frag_params and frag_params[key]:
                candidate = frag_params[key][0].strip()
                if RE_VALID_SHEET_ID.match(candidate):
                    return candidate
        if RE_VALID_SHEET_ID.match(frag):
            return frag

    # 3. Check /api/sheets/<id>/data path
    m = RE_API_PATH_ID.search(parsed.path)
    if m:
        return m.group(1)

    raise MythWeaversFetchError(
        f"Could not extract a valid Myth-Weavers sheet ID from '{raw}'. "
        "Expected a URL like https://www.myth-weavers.com/sheets/?id=2530223 or a numeric/UUID sheet ID.",
        400,
    )


def extract_sheet_data(envelope: dict) -> tuple[dict, dict]:
    """Extract (sheet_data, metadata) from a Myth-Weavers /api/sheets/<id>/data response."""
    if not isinstance(envelope, dict):
        raise MythWeaversFetchError("Unexpected non-JSON-object response from Myth-Weavers.", 502)

    if envelope.get("can_view") is False:
        raise MythWeaversFetchError(
            "This Myth-Weavers sheet is marked private and cannot be fetched publicly.", 403
        )

    data = envelope.get("data")
    if not isinstance(data, dict):
        err_msg = envelope.get("error") or envelope.get("message") or "Missing 'data' in Myth-Weavers API response."
        raise MythWeaversFetchError(str(err_msg), 502)

    sheet_data = data.get("sheet_data")
    if not isinstance(sheet_data, dict):
        raise MythWeaversFetchError("Myth-Weavers response does not contain 'sheet_data'.", 502)

    # Unwrap nested jsondata if present on older template payloads
    if isinstance(sheet_data.get("jsondata"), dict):
        sheet_data = dict(sheet_data["jsondata"])
    else:
        sheet_data = dict(sheet_data)

    if not sheet_data.get("name") and isinstance(data.get("name"), str) and data["name"].strip():
        sheet_data["name"] = data["name"].strip()

    if "_meta_sheet_data_version" not in sheet_data:
        sheet_data["_meta_sheet_data_version"] = "1"

    template = data.get("sheet_template") if isinstance(data.get("sheet_template"), dict) else {}
    meta = {
        "id": data.get("id"),
        "legacy_id": data.get("legacy_id"),
        "name": data.get("name") or sheet_data.get("name") or "character",
        "template_name": template.get("name") or "",
        "template_path": template.get("path") or "",
    }
    return sheet_data, meta


def fetch_mythweavers_sheet(url_or_id: str, timeout: int = 20) -> tuple[dict, dict]:
    """Fetch a public Myth-Weavers sheet and return (sheet_data, metadata)."""
    sheet_id = parse_mythweavers_id(url_or_id)
    api_url = f"{MYTHWEAVERS_API_BASE}/{urllib.parse.quote(sheet_id, safe='')}/data"

    req = urllib.request.Request(
        api_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw_bytes = resp.read()
    except urllib.error.HTTPError as exc:
        if exc.code == 403:
            raise MythWeaversFetchError(
                f"Myth-Weavers sheet '{sheet_id}' is private (HTTP 403).", 403
            ) from exc
        if exc.code == 404:
            raise MythWeaversFetchError(
                f"Myth-Weavers sheet '{sheet_id}' was not found (HTTP 404).", 404
            ) from exc
        raise MythWeaversFetchError(
            f"Myth-Weavers API returned HTTP {exc.code} for sheet '{sheet_id}'.", exc.code
        ) from exc
    except urllib.error.URLError as exc:
        raise MythWeaversFetchError(
            f"Failed to connect to www.myth-weavers.com: {exc.reason}", 502
        ) from exc

    try:
        envelope = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise MythWeaversFetchError("Myth-Weavers API returned invalid JSON.", 502) from exc

    sheet_data, meta = extract_sheet_data(envelope)
    meta["requested_id"] = sheet_id
    return sheet_data, meta


def default_output_filename(meta: dict) -> str:
    raw_name = (meta.get("name") or "sheet").strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", raw_name).strip("-") or "sheet"
    ident = meta.get("legacy_id") or meta.get("requested_id") or meta.get("id") or "export"
    return f"{slug}-{ident}.mythweavers.json"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="Fetch a public Myth-Weavers character sheet JSON by URL or sheet ID."
    )
    parser.add_argument(
        "sheet",
        help="Myth-Weavers sheet URL (e.g. https://www.myth-weavers.com/sheets/?id=2530223) or sheet ID",
    )
    parser.add_argument(
        "-o",
        "--out",
        help="Output JSON file path (default: <name>-<id>.mythweavers.json, use '-' for stdout)",
    )
    parser.add_argument(
        "--stdout",
        action="store_true",
        help="Print the Myth-Weavers sheet_data JSON to stdout instead of writing a file",
    )
    args = parser.parse_args(argv)

    try:
        sheet_data, meta = fetch_mythweavers_sheet(args.sheet)
    except MythWeaversFetchError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    tmpl_path = meta.get("template_path", "")
    tmpl_name = meta.get("template_name", "")
    if tmpl_path and tmpl_path.lower() != "dnd5e":
        print(
            f"Warning: sheet template is '{tmpl_name or tmpl_path}' (not D&D 5e 'dnd5e').",
            file=sys.stderr,
        )

    formatted = json.dumps(sheet_data, indent=2, ensure_ascii=False) + "\n"

    if args.stdout or args.out == "-":
        sys.stdout.write(formatted)
        return 0

    out_path = args.out or default_output_filename(meta)
    with open(out_path, "w", encoding="utf-8") as fp:
        fp.write(formatted)

    print(
        f"Saved Myth-Weavers sheet '{meta.get('name')}' ({tmpl_name or 'D&D 5e'}) to {out_path}",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
