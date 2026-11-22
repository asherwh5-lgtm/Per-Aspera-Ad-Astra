"""Loads the game's data files (data/*.json) into one Content object."""

import json
import os
from dataclasses import dataclass, field
from typing import Any, Dict, List

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")


def _load(name: str) -> Any:
    with open(os.path.join(DATA_DIR, name), encoding="utf-8") as f:
        return json.load(f)


@dataclass
class Content:
    eras: List[Dict[str, Any]]
    steps: List[Dict[str, Any]]
    rivals: List[Dict[str, Any]]
    rival_boost: float
    dilemmas: List[Dict[str, Any]]
    worlds: List[Dict[str, Any]]
    bodies: List[Dict[str, Any]]
    stars: List[Dict[str, Any]]
    step_index: Dict[str, int] = field(default_factory=dict)
    era_by_id: Dict[int, Dict[str, Any]] = field(default_factory=dict)
    rival_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    dilemma_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.step_index = {s["id"]: i for i, s in enumerate(self.steps)}
        self.era_by_id = {e["era"]: e for e in self.eras}
        self.rival_by_id = {r["id"]: r for r in self.rivals}
        self.dilemma_by_id = {d["id"]: d for d in self.dilemmas}


_cached: "Content | None" = None


def load_content() -> Content:
    global _cached
    if _cached is None:
        track = _load("track.json")
        worlds = _load("worlds.json")
        _cached = Content(
            eras=track["eras"],
            steps=track["steps"],
            rivals=track["rivals"],
            rival_boost=track.get("rival_boost", 0.04),
            dilemmas=_load("dilemmas.json")["dilemmas"],
            worlds=worlds["worlds"],
            bodies=worlds["bodies"],
            stars=_load("stars.json")["stars"],
        )
    return _cached
