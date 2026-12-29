from typing import Literal

from src.schemas.agent_state import AgentState


def router(state: AgentState) -> Literal["qa", "edit"]:
    query_type = state.get("query_type")

    if query_type == "edit":
        return "edit"

    return "qa"
