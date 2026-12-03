"""Meta OpenAPI v23.0 index & schema lookup for agentic discovery and execution."""

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List
import yaml

SPEC_PATH = Path(__file__).resolve().parents[1] / "skills" / "meta_openapi" / "business-messaging-api_v23.0.yaml"


@lru_cache(maxsize=1)
def _load_spec() -> Dict[str, Any]:
    if not SPEC_PATH.is_file():
        return {"paths": {}}
    with SPEC_PATH.open("r", encoding="utf-8") as fh:
        return yaml.safe_load(fh) or {"paths": {}}


def search_meta_openapi(query: str = "", limit: int = 12) -> List[Dict[str, Any]]:
    """Search Meta Business Messaging OpenAPI v23.0 paths, methods, and summaries."""
    spec = _load_spec()
    paths = spec.get("paths") or {}
    q = (query or "").strip().lower()
    stop_words = {"my", "the", "for", "and", "with", "this", "that", "from", "whatsapp", "list", "show", "get", "check", "all"}
    raw_tokens = [t for t in q.split() if len(t) >= 2]
    tokens = [t for t in raw_tokens if t not in stop_words] or raw_tokens
    cap = max(1, min(limit, 30))
    scored: List[tuple[int, Dict[str, Any]]] = []

    for path, methods in paths.items():
        if not isinstance(methods, dict):
            continue
        for method, op in methods.items():
            if method.lower() not in {"get", "post", "put", "patch", "delete"} or not isinstance(op, dict):
                continue
            summary = str(op.get("summary") or "")
            desc = str(op.get("description") or "")
            tags = [str(t) for t in (op.get("tags") or [])]
            hay = f"{path} {method} {summary} {desc} {' '.join(tags)}".lower()
            hits = sum(1 for tok in tokens if tok in hay) if tokens else 1
            if tokens and hits == 0:
                continue
            params = [
                {"name": p.get("name"), "in": p.get("in"), "required": bool(p.get("required"))}
                for p in (op.get("parameters") or [])
                if isinstance(p, dict)
            ]
            scored.append((
                hits,
                {
                    "method": method.upper(),
                    "path": path,
                    "summary": summary[:180],
                    "tags": tags,
                    "parameters": params[:10],
                },
            ))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:cap]]
