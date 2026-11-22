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
    projects: List[Dict[str, Any]]
    worlds: List[Dict[str, Any]]
    bodies: List[Dict[str, Any]]
    rivals: List[Dict[str, Any]]
    events: List[Dict[str, Any]]
    project_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    world_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    rival_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    event_by_id: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    era_by_id: Dict[int, Dict[str, Any]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.project_by_id = {p["id"]: p for p in self.projects}
        self.world_by_id = {w["id"]: w for w in self.worlds}
        self.rival_by_id = {r["id"]: r for r in self.rivals}
        self.event_by_id = {e["id"]: e for e in self.events}
        self.era_by_id = {e["id"]: e for e in self.eras}


_cached: "Content | None" = None


def load_content() -> Content:
    global _cached
    if _cached is None:
        worlds = _load("worlds.json")
        _cached = Content(
            eras=_load("eras.json"),
            projects=_load("projects.json"),
            worlds=worlds["worlds"],
            bodies=worlds["bodies"],
            rivals=_load("rivals.json"),
            events=_load("events.json")["events"],
        )
    return _cached
