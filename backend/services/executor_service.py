"""Isolated code execution service using Judge0 CE API.

Participant-submitted code is NEVER executed on the FastAPI server.
"""

import base64
from typing import Any

import httpx

from backend.config import get_settings
from backend.models.domain import SUPPORTED_LANGUAGES


class CodeExecutionUnavailableError(RuntimeError):
    """Raised when the isolated Judge0 sandbox cannot be reached."""


def _b64_encode(text: str) -> str:
    return base64.b64encode((text or "").encode("utf-8")).decode("ascii")


def _b64_decode(encoded: str | None) -> str:
    if not encoded:
        return ""
    try:
        return base64.b64decode(encoded).decode("utf-8", errors="replace")
    except (ValueError, TypeError):
        return encoded


def _normalize_output(text: str | None) -> str:
    if not text:
        return ""
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").split("\n")]
    return "\n".join(lines).strip()


async def execute_against_judge0(
    language: str,
    source_code: str,
    stdin_text: str,
) -> dict[str, Any]:
    """Send code to Judge0 with CPU time and memory restrictions."""
    lang_meta = SUPPORTED_LANGUAGES.get(language)
    if not lang_meta:
        raise ValueError(f"Unsupported language: {language}")

    settings = get_settings()
    headers = {"Content-Type": "application/json"}
    if settings.JUDGE0_API_KEY:
        headers["X-RapidAPI-Key"] = settings.JUDGE0_API_KEY

    payload = {
        "language_id": lang_meta["judge0_id"],
        "source_code": _b64_encode(source_code),
        "stdin": _b64_encode(stdin_text),
        "cpu_time_limit": settings.JUDGE0_TIMEOUT_SECONDS,
        "memory_limit": settings.JUDGE0_MEMORY_LIMIT_KB,
    }

    url = f"{settings.JUDGE0_API_URL}/submissions?base64_encoded=true&wait=true"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPError as exc:
        raise CodeExecutionUnavailableError(
            f"Code execution service unreachable: {exc}"
        ) from exc

    status_obj = data.get("status") or {}
    status_id = status_obj.get("id")
    status_desc = status_obj.get("description", "Unknown")

    compile_err = _b64_decode(data.get("compile_output"))
    stderr = _b64_decode(data.get("stderr"))
    stdout = _b64_decode(data.get("stdout"))
    time_sec = float(data.get("time") or 0.0)
    memory_kb = int(data.get("memory") or 0)

    return {
        "status_id": status_id,
        "status_description": status_desc,
        "compiled": not bool(compile_err.strip()) and status_id != 6,
        "stdout": _normalize_output(stdout),
        "stderr": (compile_err or stderr).strip(),
        "execution_time_ms": int(round(time_sec * 1000)),
        "memory_kb": memory_kb,
    }


async def evaluate_test_suite(
    language: str,
    source_code: str,
    sample_input: str,
    sample_output: str,
    hidden_test_cases: list[dict[str, Any]],
    include_hidden: bool,
) -> dict[str, Any]:
    """Run sample (and optionally hidden) test cases via Judge0 without leaking hidden I/O."""
    sample_res = await execute_against_judge0(language, source_code, sample_input)
    expected_sample = _normalize_output(sample_output)

    if not sample_res["compiled"]:
        return {
            "compiled": False,
            "passed": False,
            "status": "Compilation Error",
            "error": sample_res["stderr"] or "Compilation failed.",
            "sample_passed": False,
            "execution_time_ms": sample_res["execution_time_ms"],
            "memory_kb": sample_res["memory_kb"],
            "hidden_passed_count": 0,
            "hidden_total_count": len(hidden_test_cases),
        }

    if sample_res["stderr"]:
        return {
            "compiled": True,
            "passed": False,
            "status": sample_res["status_description"] or "Runtime Error",
            "error": sample_res["stderr"],
            "sample_passed": False,
            "execution_time_ms": sample_res["execution_time_ms"],
            "memory_kb": sample_res["memory_kb"],
            "hidden_passed_count": 0,
            "hidden_total_count": len(hidden_test_cases),
        }

    sample_passed = sample_res["stdout"] == expected_sample
    total_time = sample_res["execution_time_ms"]
    max_mem = sample_res["memory_kb"]

    if not include_hidden:
        return {
            "compiled": True,
            "passed": sample_passed,
            "status": "Sample Passed" if sample_passed else "Wrong Answer",
            "error": ""
            if sample_passed
            else f"Sample mismatch. Expected '{expected_sample}', got '{sample_res['stdout']}'.",
            "sample_passed": sample_passed,
            "execution_time_ms": total_time,
            "memory_kb": max_mem,
            "hidden_passed_count": 0,
            "hidden_total_count": len(hidden_test_cases),
        }

    if not sample_passed:
        return {
            "compiled": True,
            "passed": False,
            "status": "Wrong Answer",
            "error": "Sample test case failed. Fix sample behavior before submitting.",
            "sample_passed": False,
            "execution_time_ms": total_time,
            "memory_kb": max_mem,
            "hidden_passed_count": 0,
            "hidden_total_count": len(hidden_test_cases),
        }

    hidden_passed = 0
    first_failure_status = "Wrong Answer"
    for tc in hidden_test_cases:
        res = await execute_against_judge0(
            language, source_code, tc.get("input", "")
        )
        total_time = max(total_time, res["execution_time_ms"])
        max_mem = max(max_mem, res["memory_kb"])
        if not res["compiled"] or res["stderr"]:
            first_failure_status = res["status_description"] or "Runtime Error"
            break
        if res["stdout"] == _normalize_output(tc.get("expected_output", "")):
            hidden_passed += 1
        else:
            first_failure_status = "Wrong Answer"

    all_passed = sample_passed and hidden_passed == len(hidden_test_cases)
    return {
        "compiled": True,
        "passed": all_passed,
        "status": "Accepted" if all_passed else first_failure_status,
        "error": ""
        if all_passed
        else f"Passed {hidden_passed}/{len(hidden_test_cases)} hidden test cases.",
        "sample_passed": sample_passed,
        "execution_time_ms": total_time,
        "memory_kb": max_mem,
        "hidden_passed_count": hidden_passed,
        "hidden_total_count": len(hidden_test_cases),
    }
