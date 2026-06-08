"""
Incremental JSON array parser for streaming LLM output.

Parses a stream of text chunks to extract individual JSON objects from an array.
Used when the LLM outputs content like: [{...}, {...}, ...]

States: IDLE → IN_JSON_ARRAY → IN_JSON_OBJECT → DONE

Events emitted:
  ("item", {"item": {...}})         — a single parsed review item
  ("done", {"total": N})            — stream parsing complete
  ("raw_text", {"content": "..."})  — fallback for unparseable content
"""
import json
from dataclasses import dataclass, field
from enum import Enum, auto
from typing import List, Tuple, Optional


class State(Enum):
    IDLE = auto()
    IN_JSON_ARRAY = auto()
    IN_JSON_OBJECT = auto()
    DONE = auto()


@dataclass
class StreamParser:
    state: State = State.IDLE
    buffer: str = ""
    json_object_buffer: str = ""
    brace_depth: int = 0
    total_items: int = 0

    def feed(self, chunk: str) -> List[Tuple[str, dict]]:
        """Feed a chunk of content. Returns a list of (event_type, data) tuples."""
        events: List[Tuple[str, dict]] = []
        self.buffer += chunk

        max_iter = 500
        iterations = 0

        while self.buffer and iterations < max_iter:
            iterations += 1
            prev_len = len(self.buffer)
            prev_state = self.state

            if self.state == State.IDLE:
                events.extend(self._handle_idle())
            elif self.state == State.IN_JSON_ARRAY:
                events.extend(self._handle_in_json_array())
            elif self.state == State.IN_JSON_OBJECT:
                events.extend(self._handle_in_json_object())
            elif self.state == State.DONE:
                break
            else:
                break

            if self.state == prev_state and len(self.buffer) == prev_len:
                break

        return events

    def flush(self) -> List[Tuple[str, dict]]:
        """Call when stream ends. Emits any remaining buffered content."""
        events: List[Tuple[str, dict]] = []

        if self.state == State.IN_JSON_OBJECT:
            item = self._try_parse_json_object(self.json_object_buffer)
            if item:
                events.append(("item", {"item": item}))
                self.total_items += 1

        if self.state != State.DONE:
            if self.total_items > 0:
                events.append(("done", {"total": self.total_items}))
            elif self.buffer.strip():
                events.append(("raw_text", {"content": self.buffer.strip()}))
            self.state = State.DONE

        return events

    def _handle_idle(self) -> List[Tuple[str, dict]]:
        """Skip leading content until we find the JSON array start."""
        stripped = self.buffer.lstrip()

        if not stripped:
            self.buffer = ""
            return []

        # Skip markdown code fences
        while stripped.startswith("```"):
            fence_end = stripped.find("\n")
            if fence_end != -1:
                stripped = stripped[fence_end + 1:].lstrip()
            else:
                # Fence not closed yet
                if len(stripped) > 100:
                    stripped = stripped[3:]
                else:
                    self.buffer = stripped
                    return []

        self.buffer = stripped

        bracket_pos = self.buffer.find("[")
        if bracket_pos != -1:
            self.buffer = self.buffer[bracket_pos + 1:]
            self.state = State.IN_JSON_ARRAY
            return []

        # No [ found yet, keep a reasonable window
        if len(self.buffer) > 2000:
            self.buffer = self.buffer[-500:]

        return []

    def _handle_in_json_array(self) -> List[Tuple[str, dict]]:
        """Inside the JSON array, look for individual objects."""
        stripped = self.buffer.lstrip()
        if not stripped:
            self.buffer = ""
            return []

        if stripped[0] == "]":
            self.buffer = stripped[1:]
            self.state = State.DONE
            return [("done", {"total": self.total_items})]

        if stripped[0] == ",":
            self.buffer = stripped[1:].lstrip()
            return []

        if stripped[0] == "{":
            self.json_object_buffer = "{"
            self.brace_depth = 1
            self.buffer = stripped[1:]
            self.state = State.IN_JSON_OBJECT
            return []

        # Skip unexpected characters
        self.buffer = stripped[1:]
        return []

    def _handle_in_json_object(self) -> List[Tuple[str, dict]]:
        """Inside a JSON object, track brace depth to detect object end."""
        events: List[Tuple[str, dict]] = []
        i = 0

        while i < len(self.buffer):
            char = self.buffer[i]

            if char == "{":
                self.brace_depth += 1
                self.json_object_buffer += char
            elif char == "}":
                self.brace_depth -= 1
                self.json_object_buffer += char
                if self.brace_depth == 0:
                    item = self._try_parse_json_object(self.json_object_buffer)
                    if item:
                        events.append(("item", {"item": item}))
                        self.total_items += 1
                    self.json_object_buffer = ""
                    self.buffer = self.buffer[i + 1:]
                    self.state = State.IN_JSON_ARRAY
                    return events
            elif char == '"':
                self.json_object_buffer += char
                i += 1
                while i < len(self.buffer):
                    c = self.buffer[i]
                    self.json_object_buffer += c
                    if c == "\\" and i + 1 < len(self.buffer):
                        i += 1
                        self.json_object_buffer += self.buffer[i]
                    elif c == '"':
                        break
                    i += 1
            else:
                self.json_object_buffer += char

            i += 1

        self.buffer = ""
        return events

    @staticmethod
    def _try_parse_json_object(json_str: str) -> Optional[dict]:
        """Try to parse a JSON object string, return dict or None."""
        try:
            result = json.loads(json_str)
            if isinstance(result, dict) and "id" in result:
                return result
        except (json.JSONDecodeError, ValueError):
            pass
        return None
