"""Load structured Markdown skills for OpenRouter agentic workflows & on-the-fly building."""

from pathlib import Path
from typing import Dict, List

SKILLS_DIR = Path(__file__).resolve().parents[1] / "skills"


def list_skills() -> List[Dict[str, str]]:
    """Return available skill names, filenames, and first-line descriptions."""
    if not SKILLS_DIR.is_dir():
        return []
    items: List[Dict[str, str]] = []
    for path in sorted(SKILLS_DIR.glob("*.md")):
        lines = [ln.strip() for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        title = lines[0].lstrip("#").strip() if lines else path.stem
        summary = next((ln for ln in lines[1:] if not ln.startswith("#")), "")[:160]
        items.append({"name": path.stem, "title": title, "summary": summary})
    return items


def load_skill(name: str) -> str:
    """Load the full Markdown content of a named skill."""
    path = SKILLS_DIR / f"{name}.md"
    if not path.is_file():
        return ""
    return path.read_text(encoding="utf-8")


def load_all_skills_text(max_chars: int = 8000) -> str:
    """Concatenate all skills into a concise prompt-ready knowledge block."""
    chunks: List[str] = []
    for item in list_skills():
        content = load_skill(item["name"])
        if content:
            chunks.append(content.strip())
    return "\n\n---\n\n".join(chunks)[:max_chars]
