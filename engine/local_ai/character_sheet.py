"""Character Reference Sheet Builder & Consistency Manager.

Defines canonical character attributes (face, hair, clothing, body proportions,
colors, age appearance, distinguishing features) and generates local ComfyUI
reference sheets before any scene image is generated so IP-Adapter conditioning
keeps every character visually identical across the entire short film.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .model_config import get_style_lock

REQUIRED_CHARACTER_FIELDS = [
    "id",
    "name",
    "face",
    "hair",
    "clothing",
    "bodyProportions",
    "colorPalette",
    "ageAppearance",
    "distinguishingFeatures",
]


def build_character_prompt_token(char: dict[str, Any]) -> str:
    colors = ", ".join(char.get("colorPalette") or [])
    parts = [
        f"{char.get('ageAppearance', 'adult')} {char.get('name', 'character')}",
        f"face: {char.get('face', '')}",
        f"hair: {char.get('hair', '')}",
        f"wearing {char.get('clothing', '')}",
        f"build: {char.get('bodyProportions', '')}",
        f"colors: {colors}" if colors else "",
        f"distinguishing features: {char.get('distinguishingFeatures', '')}",
    ]
    return ", ".join(p.strip() for p in parts if p and p.strip())


def build_character_sheet_prompt(char: dict[str, Any]) -> tuple[str, str]:
    style = get_style_lock()
    token = build_character_prompt_token(char)
    # Single clean 2D portrait (not a multi-panel split sheet) so IP-Adapter transfers
    # exact face/hair/clothing without injecting split-screen panels into scenes.
    positive = (
        f"solo 2d anime character portrait, upper body, facing slightly three-quarter view, "
        f"clean neutral studio background, crisp black ink outlines, flat 2d cel shading, "
        f"{token}, {style['positiveStyleTokens']}"
    )
    negative = (
        f"multiple views, character turnaround, split screen, multi panel, two people, collage, "
        f"cropped head, extreme shadow hiding face, {style['negativeStyleTokens']}"
    )
    return positive, negative


def validate_character_bible(characters: list[dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    if not isinstance(characters, list) or len(characters) == 0:
        return ["characters list must contain at least one character definition."]
    seen: set[str] = set()
    for idx, ch in enumerate(characters):
        cid = ch.get("id")
        if not cid:
            errors.append(f"character[{idx}]: missing id")
            continue
        if cid in seen:
            errors.append(f"duplicate character id '{cid}'")
        seen.add(cid)
        for field in REQUIRED_CHARACTER_FIELDS:
            val = ch.get(field)
            if val is None or (isinstance(val, str) and not val.strip()) or (isinstance(val, list) and not val):
                errors.append(f"character '{cid}': missing required trait '{field}'")
    return errors


def create_character_bible(ep_dir: Path, script: dict[str, Any]) -> dict[str, Any]:
    """Create and persist characters.json with canonical tokens and reference sheet paths."""
    raw_chars = script.get("characters") or []
    errors = validate_character_bible(raw_chars)
    if errors:
        raise ValueError("Invalid character definitions: " + "; ".join(errors))

    char_dir = ep_dir / "assets" / "characters"
    char_dir.mkdir(parents=True, exist_ok=True)

    entries: list[dict[str, Any]] = []
    for idx, ch in enumerate(raw_chars):
        pos, neg = build_character_sheet_prompt(ch)
        ref_rel = f"assets/characters/{ch['id']}_sheet.png"
        entries.append({
            **ch,
            "canonicalPrompt": build_character_prompt_token(ch),
            "sheetPrompt": pos,
            "sheetNegativePrompt": neg,
            "referenceImage": ref_rel,
            "seed": 41000 + idx * 137,
        })

    bible = {
        "episode": ep_dir.name,
        "characterCount": len(entries),
        "characters": entries,
    }
    (ep_dir / "characters.json").write_text(json.dumps(bible, indent=2) + "\n", encoding="utf-8")
    return bible


def generate_character_sheets(ep_dir: Path, script: dict[str, Any], comfy_client: Any) -> dict[str, Any]:
    """Generate actual 2D character reference sheet PNGs via local ComfyUI before scene generation."""
    bible = create_character_bible(ep_dir, script)
    for ch in bible["characters"]:
        out_path = ep_dir / ch["referenceImage"]
        comfy_client.generate_character_sheet(
            positive_prompt=ch["sheetPrompt"],
            negative_prompt=ch["sheetNegativePrompt"],
            seed=ch["seed"],
            output_path=out_path,
        )
        ch["referenceGenerated"] = out_path.exists()
    (ep_dir / "characters.json").write_text(json.dumps(bible, indent=2) + "\n", encoding="utf-8")
    return bible
