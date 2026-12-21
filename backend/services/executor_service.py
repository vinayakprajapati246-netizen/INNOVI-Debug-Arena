"""Isolated remote code execution service (Judge0 CE + Wandbox fallback).

Participant-submitted code is NEVER executed on the FastAPI server.
"""

import asyncio
import base64
import re
import time
from typing import Any

import httpx

from backend.config import get_settings
from backend.models.domain import SUPPORTED_LANGUAGES

WANDBOX_API_URL = "https://wandbox.org/api/compile.json"
WANDBOX_COMPILERS = {
    "python": "cpython-3.15.2",
    "c": "gcc-13.2.0-c",
    "cpp": "gcc-13.2.0",
    "java": "openjdk-jdk-21+35",
}

# Short circuit-breaker when public ce.judge0.com returns 502/5xx so hidden test
# suites don't repeat failing Judge0 requests on every test case.
_judge0_cooldown_until: float = 0.0


class CodeExecutionUnavailableError(RuntimeError):
    """Raised when all isolated remote execution sandboxes are unreachable."""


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


def _is_transient_wandbox_infra_error(data: dict[str, Any]) -> bool:
    """Detect transient Wandbox container-spawn failures (e.g. OCI crun status 126)."""
    combined = " ".join(
        [
            str(data.get("compiler_error") or ""),
            str(data.get("program_error") or ""),
            str(data.get("compiler_message") or ""),
        ]
    ).lower()
    return (
        str(data.get("status", "")) == "126"
        or "oci runtime error" in combined
        or "resource temporarily unavailable" in combined
    )


async def _run_judge0_once(
    language: str,
    source_code: str,
    stdin_text: str,
) -> dict[str, Any]:
    lang_meta = SUPPORTED_LANGUAGES[language]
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
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.post(url, json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()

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


async def execute_against_wandbox(
    language: str,
    source_code: str,
    stdin_text: str,
) -> dict[str, Any]:
    """Execute code in Wandbox's isolated remote container sandbox with retry."""
    compiler = WANDBOX_COMPILERS.get(language)
    if not compiler:
        raise ValueError(f"Unsupported language: {language}")

    code_to_send = source_code
    if language == "java":
        # Wandbox compiles code as prog.java, so `public class Main` must be non-public `class Main`.
        code_to_send = re.sub(r"\bpublic\s+class\s+Main\b", "class Main", source_code)

    last_error: str = ""
    data: dict[str, Any] = {}
    elapsed_ms = 1

    async with httpx.AsyncClient(timeout=18.0) as client:
        for attempt in range(4):
            started = time.monotonic()
            try:
                response = await client.post(
                    WANDBOX_API_URL,
                    json={
                        "compiler": compiler,
                        "code": code_to_send,
                        "stdin": stdin_text,
                    },
                )
                response.raise_for_status()
                data = response.json()
                elapsed_ms = max(1, int(round((time.monotonic() - started) * 1000)))
            except httpx.HTTPError as exc:
                last_error = str(exc)
                if attempt < 3:
                    await asyncio.sleep(0.4 * (attempt + 1))
                    continue
                raise CodeExecutionUnavailableError(
                    f"Remote execution sandbox unreachable: {exc}"
                ) from exc

            if _is_transient_wandbox_infra_error(data):
                last_error = (
                    data.get("compiler_error") or data.get("program_error") or "Sandbox busy"
                ).strip()
                if attempt < 3:
                    await asyncio.sleep(0.4 * (attempt + 1))
                    continue
                raise CodeExecutionUnavailableError(
                    f"Remote sandbox temporarily busy ({last_error}). Please try again."
                )

            break

    compiler_err = (data.get("compiler_error") or "").strip()
    if compiler_err:
        return {
            "status_id": 6,
            "status_description": "Compilation Error",
            "compiled": False,
            "stdout": "",
            "stderr": compiler_err,
            "execution_time_ms": elapsed_ms,
            "memory_kb": 0,
        }

    program_err = (data.get("program_error") or "").strip()
    signal = (data.get("signal") or "").strip()
    exit_status = str(data.get("status", "0"))
    stdout = _normalize_output(data.get("program_output") or "")

    runtime_err = program_err
    if not runtime_err and (exit_status != "0" or signal):
        runtime_err = (
            f"Process terminated with signal {signal}"
            if signal
            else f"Runtime Error (exit code {exit_status})"
        )

    return {
        "status_id": 3 if not runtime_err else 11,
        "status_description": "Accepted" if not runtime_err else "Runtime Error",
        "compiled": True,
        "stdout": stdout,
        "stderr": runtime_err,
        "execution_time_ms": elapsed_ms,
        "memory_kb": 16384,
    }


async def execute_against_judge0(
    language: str,
    source_code: str,
    stdin_text: str,
) -> dict[str, Any]:
    """Execute code via Judge0 first, falling back to Wandbox if Judge0 fails."""
    global _judge0_cooldown_until
    if language not in SUPPORTED_LANGUAGES:
        raise ValueError(f"Unsupported language: {language}")

    settings = get_settings()
    now = time.monotonic()
    should_try_judge0 = (
        bool(settings.JUDGE0_API_KEY)
        or settings.JUDGE0_API_URL != "https://ce.judge0.com"
        or now >= _judge0_cooldown_until
    )

    if should_try_judge0:
        try:
            return await _run_judge0_once(language, source_code, stdin_text)
        except httpx.HTTPError as exc:
            _judge0_cooldown_until = time.monotonic() + 120.0
            try:
                return await execute_against_wandbox(language, source_code, stdin_text)
            except CodeExecutionUnavailableError as wb_exc:
                raise CodeExecutionUnavailableError(
                    f"Code execution service unreachable (Judge0: {exc}; Fallback: {wb_exc})"
                ) from wb_exc

    return await execute_against_wandbox(language, source_code, stdin_text)


async def evaluate_test_suite(
    language: str,
    source_code: str,
    sample_input: str,
    sample_output: str,
    hidden_test_cases: list[dict[str, Any]],
    include_hidden: bool,
) -> dict[str, Any]:
    """Run sample (and optionally hidden) test cases remotely without leaking hidden I/O."""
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
