"""Core domain constants for INNOVI Debug Arena."""

from typing import Any

DIFFICULTY_POINTS = {
    "Easy": 100,
    "Medium": 200,
    "Hard": 300,
}

FIRST_ATTEMPT_BONUS = 20
MAX_BASE_SCORE = 3000

SUPPORTED_LANGUAGES = {
    "python": {"label": "Python 3", "judge0_id": 71},
    "c": {"label": "C (GCC)", "judge0_id": 50},
    "cpp": {"label": "C++ (G++ 17)", "judge0_id": 54},
    "java": {"label": "Java 17", "judge0_id": 62},
}

DEFAULT_RULES = [
    "Participation is strictly individual; team collaboration or sharing solutions is prohibited.",
    "Every participant must register and compete using their own verified account.",
    "All 15 levels must be completed sequentially. Completing Level N unlocks Level N+1.",
    "Participants cannot skip locked levels or manually alter progression state.",
    "Only submissions that pass all sample and hidden test cases receive completion points.",
    "Participants may solve challenges using Python, C, C++, or Java.",
    "Using a hint on a level permanently disables the +20 first-attempt bonus for that level.",
    "Attempting to exploit, inspect, or tamper with the platform results in immediate disqualification.",
    "Admin decisions regarding rankings, disqualifications, and rule interpretations are final.",
    "All submissions must be completed within the configured competition duration and per-level time limits.",
]

ACHIEVEMENT_CATALOG: list[dict[str, Any]] = [
    {
        "id": "first_blood",
        "name": "First Blood",
        "description": "Complete your very first debugging level.",
    },
    {
        "id": "bug_hunter",
        "name": "Bug Hunter",
        "description": "Complete at least 5 debugging levels.",
    },
    {
        "id": "code_master",
        "name": "Code Master",
        "description": "Complete all 5 Easy levels (Levels 1-5).",
    },
    {
        "id": "debug_expert",
        "name": "Debug Expert",
        "description": "Complete all 5 Medium levels (Levels 6-10).",
    },
    {
        "id": "arena_champion",
        "name": "Arena Champion",
        "description": "Conquer all 15 levels of INNOVI Debug Arena.",
    },
]


def evaluate_unlocked_achievements(completed_levels: list[int]) -> list[str]:
    """Return achievement IDs earned for a given list of completed level numbers."""
    done = set(completed_levels)
    earned: list[str] = []
    if len(done) >= 1:
        earned.append("first_blood")
    if len(done) >= 5:
        earned.append("bug_hunter")
    if {1, 2, 3, 4, 5}.issubset(done):
        earned.append("code_master")
    if {6, 7, 8, 9, 10}.issubset(done):
        earned.append("debug_expert")
    if len(done) >= 15:
        earned.append("arena_champion")
    return earned
