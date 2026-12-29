from typing import Any, Literal, TypedDict


class AgentState(TypedDict):
    user_query: str
    documentContent: str
    result: dict[str, Any] | None
    query_type: Literal["qa", "edit"]
