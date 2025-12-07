import os
from pathlib import Path
from pydantic import BaseModel


class Settings(BaseModel):
    """Application configuration for the batch app."""

    # Parallax HTTP endpoint (assumes parallax run --port 3000)
    parallax_base_url: str = os.getenv("PARALLAX_BASE_URL", "http://localhost:3000")

    # OpenAI-compatible chat endpoint exposed by Parallax
    parallax_chat_path: str = os.getenv("PARALLAX_CHAT_PATH", "/v1/chat/completions")

    # Maximum concurrent requests to Parallax from this app
    max_concurrent_tasks: int = int(os.getenv("MAX_CONCURRENT_TASKS", "2"))

    # Base directory for reading/writing files (can be absolute or relative)
    workspace_root: Path = Path(os.getenv("WORKSPACE_ROOT", ".")).resolve()


settings = Settings()
