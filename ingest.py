"""
Taste Vault universal ingest script (Python).
Screenshot in, objective design vocabulary out.

Usage:
    python ingest.py "path/to/screenshot.png" [more paths...]

Supported backends:
    - Claude CLI installed (`claude -p`)
    - GEMINI_API_KEY environment variable set
    - ANTHROPIC_API_KEY environment variable set
"""

import os
import sys
import json
import base64
import shutil
import re
import urllib.request
import subprocess
from pathlib import Path
from datetime import date

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "data" / "gallery.json"
IMAGES_DIR = ROOT / "images"

def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return cleaned[:40] or "entry"

def build_prompt(collections_summary: str, image_path: Path) -> str:
    return f"""Read the website screenshot image.

You are an expert UI designer cataloging a personal taste gallery. Analyze this website screenshot and return ONLY a valid JSON object (no markdown fences, no explanatory commentary) with this exact shape:
{{
  "title": "short site/brand name visible or descriptive name",
  "family": "aesthetic family, e.g. 'warm editorial x print DNA'",
  "vocabulary": ["5-8 objective design-vocabulary terms an expert would use: texture treatments, type moves, color logic, layout devices, marginalia"],
  "note": "one sentence: the single most stealable idea in this design",
  "imageRecipe": "an image-generation prompt that would recreate this design's hero/background image STYLE with the subject swapped out: describe treatment, texture, palette, lighting, composition and negative space precisely, and write the subject as a bracketed slot like [SUBJECT: original subject here]. If the design has no meaningful hero image, use null.",
  "heroUsage": "one sentence describing exactly how the hero image sits in THIS layout - full-bleed vs isolated-on-white vs split-panel vs dimmed-behind-UI, which zones stay empty for text, where nav/CTAs overlap. Null if no hero image.",
  "collection": "<one of: {collections_summary} | or 'NEW'>",
  "newCollection": {{ "id": "kebab-id", "name": "Name", "description": "...", "deployFor": "...", "vocabulary": ["..."], "risk": "one bold move suggestion", "accent": "#hex", "imageStyle": "generalized [SUBJECT] image-style template for this collection" }}
}}
Rules:
- vocabulary must be objective and promptable (usable directly in a design brief), not vague fluff.
- imageRecipe must describe the background/hero composition with high fidelity.
- Only use 'NEW' + newCollection if the screenshot genuinely fits none of the existing collections.
- Return raw JSON only."""

def analyze_with_claude_cli(image_path: Path, prompt: str) -> dict:
    full_prompt = f"Read the image at this exact path: {image_path.as_posix()}\n\n{prompt}"
    proc = subprocess.run(
        ["claude", "-p", full_prompt, "--output-format", "text"],
        capture_output=True,
        text=True,
        timeout=180,
        shell=True
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Claude CLI error: {proc.stderr or proc.stdout}")
    text = proc.stdout.strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError(f"No JSON found in Claude output: {text[:300]}")
    return json.loads(match.group(0))

def analyze_with_gemini_api(image_path: Path, prompt: str, api_key: str) -> dict:
    mime_type = "image/png"
    if image_path.suffix.lower() in [".jpg", ".jpeg"]:
        mime_type = "image/jpeg"
    elif image_path.suffix.lower() == ".webp":
        mime_type = "image/webp"

    with open(image_path, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode("utf-8")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    payload = {
        "contents": [
            {
                "parts": [
                    {"inline_data": {"mime_type": mime_type, "data": img_b64}},
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "response_mime_type": "application/json"
        }
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        candidate = res["candidates"][0]["content"]["parts"][0]["text"]
        match = re.search(r"\{[\s\S]*\}", candidate)
        if match:
            return json.loads(match.group(0))
        return json.loads(candidate)

def analyze_with_anthropic_api(image_path: Path, prompt: str, api_key: str) -> dict:
    mime_type = "image/png"
    if image_path.suffix.lower() in [".jpg", ".jpeg"]:
        mime_type = "image/jpeg"
    elif image_path.suffix.lower() == ".webp":
        mime_type = "image/webp"

    with open(image_path, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode("utf-8")

    url = "https://api.anthropic.com/v1/messages"
    payload = {
        "model": "claude-3-5-sonnet-20241022",
        "max_tokens": 2048,
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": mime_type,
                            "data": img_b64
                        }
                    },
                    {"type": "text", "text": prompt}
                ]
            }
        ]
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01"
        }
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        candidate = res["content"][0]["text"]
        match = re.search(r"\{[\s\S]*\}", candidate)
        if match:
            return json.loads(match.group(0))
        return json.loads(candidate)

def extract_metadata(image_path: Path, collections_summary: str) -> dict:
    prompt = build_prompt(collections_summary, image_path)

    gemini_key = os.getenv("GEMINI_API_KEY")
    if gemini_key:
        try:
            return analyze_with_gemini_api(image_path, prompt, gemini_key)
        except Exception as e:
            print(f"  [!] Gemini API error ({e}), trying fallback...")

    anthropic_key = os.getenv("ANTHROPIC_API_KEY")
    if anthropic_key:
        try:
            return analyze_with_anthropic_api(image_path, prompt, anthropic_key)
        except Exception as e:
            print(f"  [!] Anthropic API error ({e}), trying fallback...")

    try:
        return analyze_with_claude_cli(image_path, prompt)
    except Exception as e:
        raise RuntimeError(
            f"Extraction failed: {e}\n"
            "Tip: Install 'claude' CLI or set GEMINI_API_KEY or ANTHROPIC_API_KEY environment variable."
        )

def main():
    if len(sys.argv) < 2:
        print('Usage: python ingest.py "C:\\path\\to\\screenshot.png" [more...]')
        sys.exit(1)

    with open(DATA_PATH, "r", encoding="utf-8") as f:
        gallery = json.load(f)

    collections_summary = " | ".join(c["id"] for c in gallery.get("collections", []))
    today = date.today().isoformat()
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    for arg in sys.argv[1:]:
        src = Path(arg).resolve()
        if not src.exists():
            print(f"✗ Not found: {src}")
            continue

        print(f"→ Extracting design vocabulary from: {src.name}...")
        try:
            result = extract_metadata(src, collections_summary)
        except Exception as err:
            print(f"✗ Failed: {err}")
            continue

        title = result.get("title", "Untitled Reference")
        base_id = slugify(title)
        entry_id = base_id
        counter = 2
        while any(e.get("id") == entry_id for e in gallery["entries"]):
            entry_id = f"{base_id}-{counter}"
            counter += 1

        ext = src.suffix.lower() if src.suffix.lower() in [".png", ".jpg", ".jpeg", ".webp"] else ".png"
        file_name = f"{entry_id}{ext}"
        dest_path = IMAGES_DIR / file_name
        shutil.copyfile(src, dest_path)

        collection_id = result.get("collection", "unsorted")
        if collection_id == "NEW" and "newCollection" in result:
            nc = result["newCollection"]
            if not any(c.get("id") == nc.get("id") for c in gallery["collections"]):
                gallery["collections"].append(nc)
                print(f"  + New collection seeded: {nc.get('name')}")
            collection_id = nc.get("id")

        if not any(c.get("id") == collection_id for c in gallery["collections"]):
            collection_id = gallery["collections"][0]["id"] if gallery["collections"] else "unsorted"

        entry = {
            "id": entry_id,
            "file": file_name,
            "title": title,
            "collection": collection_id,
            "family": result.get("family", "Unknown"),
            "vocabulary": result.get("vocabulary", []),
            "note": result.get("note", ""),
            "added": today,
        }
        if result.get("imageRecipe"):
            entry["imageRecipe"] = result["imageRecipe"]
        if result.get("heroUsage"):
            entry["heroUsage"] = result["heroUsage"]

        gallery["entries"].insert(0, entry)
        print(f"  ✓ Saved '{title}' → {collection_id} ({len(entry['vocabulary'])} terms)")

    with open(DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(gallery, f, indent=2, ensure_ascii=False)

    print(f"\nSuccessfully updated {DATA_PATH} ({len(gallery['entries'])} total entries).")

if __name__ == "__main__":
    main()
