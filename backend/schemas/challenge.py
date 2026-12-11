"""Challenge execution, hint, and submission schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class CodeExecutionRequest(BaseModel):
    level_number: int = Field(..., ge=1, le=100)
    language: Literal["python", "c", "cpp", "java"]
    source_code: str = Field(..., min_length=1, max_length=65536)


class RevealHintRequest(BaseModel):
    level_number: int = Field(..., ge=1, le=100)
