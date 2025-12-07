from typing import Any, Dict, List, Optional

import httpx

from .config import settings


async def generate_chat_completion(
    messages: List[Dict[str, Any]],
    max_tokens: int = 1024,
    model: Optional[str] = None,
) -> str:
    """Call Parallax's OpenAI-compatible chat endpoint and return the text output.

    This is a minimal helper; you can extend it with temperature, top_p, etc.
    """
    url = settings.parallax_base_url.rstrip("/") + settings.parallax_chat_path
    payload: Dict[str, Any] = {
        "messages": messages,
        "max_tokens": max_tokens,
        "stream": False,
    }
    if model is not None:
        payload["model"] = model

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()

    # OpenAI-style response: choices[0].message.content
    choices = data.get("choices") or []
    if not choices:
        raise RuntimeError("Empty response from Parallax /v1/chat/completions")
    message = choices[0].get("message") or {}
    content = message.get("content")
    if content is None:
        raise RuntimeError("No content field in Parallax response")
    return content

