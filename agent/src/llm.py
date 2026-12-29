from functools import lru_cache
from typing import Literal, TypedDict

from langchain_openai import ChatOpenAI

from src.config.envConfig import env

ModelTier = Literal["fast", "high"]


class ModelConfig(TypedDict):
    model: str
    api_key: str
    base_url: str | None




MODEL_MAP: dict[ModelTier, ModelConfig] = {
    "fast": {
        "model": "gemini-3.5-flash-lite",
        "api_key": env.gemini_api_key,
        "base_url":"https://generativelanguage.googleapis.com/v1beta/openai/",
    },
    "high": {
        "model": "gpt-6.1-terra",
        "api_key": env.openai_api_key,
        "base_url": None,
    },
}


@lru_cache(maxsize=8)
def llm(tier: ModelTier = "fast", temperature: float = 0.2) -> ChatOpenAI:
    cfg = MODEL_MAP[tier]
    return ChatOpenAI(
        model=cfg["model"],
        api_key=cfg["api_key"],
        base_url=cfg["base_url"],
        temperature=temperature,
    )