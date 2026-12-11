"""Admin management Pydantic schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class HiddenTestCaseSchema(BaseModel):
    input: str = Field(default="")
    expected_output: str = Field(default="")


class QuestionUpsertRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    description: str = Field(..., min_length=5)
    instructions: str = Field(..., min_length=3)
    difficulty: Literal["Easy", "Medium", "Hard"]
    points: int = Field(..., ge=10, le=5000)
    time_limit_minutes: int = Field(..., ge=1, le=180)
    sample_input: str = Field(default="")
    sample_output: str = Field(default="")
    hint: str = Field(default="")
    buggy_code: dict[str, str] = Field(default_factory=dict)
    hidden_test_cases: list[HiddenTestCaseSchema] = Field(default_factory=list)
    assign_level_id: str | None = None


class LevelUpsertRequest(BaseModel):
    level_number: int = Field(..., ge=1, le=100)
    question_id: str = Field(..., min_length=1)
    difficulty: Literal["Easy", "Medium", "Hard"]
    points: int = Field(..., ge=10, le=5000)
    time_limit_minutes: int = Field(..., ge=1, le=180)
    is_active: bool = True
    admin_locked: bool = False


class LevelReorderRequest(BaseModel):
    ordered_level_ids: list[str] = Field(..., min_length=1)


class BlockParticipantRequest(BaseModel):
    blocked: bool
    reason: str = Field(default="Policy enforcement by administrator", max_length=300)


class CompetitionSettingsUpdateRequest(BaseModel):
    status: Literal["Upcoming", "Live", "Paused", "Ended"] | None = None
    registrations_open: bool | None = None
    start_date_time: str | None = None
    duration_minutes: int | None = Field(default=None, ge=5, le=1440)
    results_published: bool | None = None
    rules: list[str] | None = None


class LeaderboardResetRequest(BaseModel):
    confirmation_phrase: str = Field(...)
    archive_snapshot: bool = True
