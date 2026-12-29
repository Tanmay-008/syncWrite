from src.llm import llm
from src.prompts import EDIT_NODE_PROMPT
from src.schemas.agent_state import AgentState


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

    
    edit_llm = llm(tier="high" ,temperature=0.2)
    response = edit_llm.invoke(
        [
            ("system", EDIT_NODE_PROMPT),
            (
                "human",
                f"<document>\n{document}\n</document>\n\n<user_query>\n{user_query}\n</user_query>",
            ),
        ]
    )

    edited_content = response.text.strip() or document
    return {
        "result": {
            "type": "edit",
            "content": edited_content,
        }
    }