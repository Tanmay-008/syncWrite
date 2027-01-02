from typing import Annotated, Any, Literal, NotRequired, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages


class AgentState(TypedDict):
    user_query: str
    documentContent: str
    result: dict[str, Any] | None
    query_type: Literal["qa", "edit"]
    messages: NotRequired[Annotated[list[AnyMessage], add_messages]]
