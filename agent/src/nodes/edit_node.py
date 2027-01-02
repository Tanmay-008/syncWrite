from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from src.llm import llm
from src.prompts import EDIT_NODE_PROMPT
from src.schemas.agent_state import AgentState

MAX_HISTORY_MESSAGES = 10


def edit_node(state: AgentState) -> dict:
    document = state.get("documentContent", "")
    user_query = state.get("user_query", "").strip()

    if not user_query or not document.strip():
        return {
            "result": {
                "type": "edit",
                "content": document,
            }
        }

    history = state.get("messages", [])[-MAX_HISTORY_MESSAGES:]

    edit_llm = llm(tier="high", temperature=0.2)
    response = edit_llm.invoke(
        [
            SystemMessage(content=EDIT_NODE_PROMPT),
            SystemMessage(content=f"<document>\n{document}\n</document>"),
            *history,
            HumanMessage(content=user_query),
        ]
    )

    edited_content = response.text.strip() or document
    return {
        "result": {
            "type": "edit",
            "content": edited_content,
        },
        "messages": [
            HumanMessage(content=user_query),
            AIMessage(content="Applied the requested edit to the document."),
        ],
    }
