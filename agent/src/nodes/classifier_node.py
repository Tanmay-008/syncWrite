from typing import Literal

from src.llm import llm
from src.prompts import ROUTER_NODE_PROMPT
from src.schemas.agent_state import AgentState


def classifier_node(state: AgentState) -> dict[str, Literal["qa", "edit"]]:
    user_query = state["user_query"].strip()
    if not user_query:
        return {"query_type": "qa"}

    model = llm(tier="fast")
    res = model.invoke([
        ("system", ROUTER_NODE_PROMPT),
        ("human", user_query),
    ])

    cleaned = res.text.strip(" \n\t\"'.,`").lower()
    print("cleaned: ", cleaned)
    query_type: Literal["qa", "edit"] = "edit" if cleaned == "edit" else "qa"
    return {"query_type": query_type}