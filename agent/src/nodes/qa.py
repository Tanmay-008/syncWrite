from src.llm import llm
from src.prompts import QA_NODE_PROMPT
from src.schemas.agent_state import AgentState


def qa_node(state: AgentState) -> dict:
    document = state.get("documentContent", "").strip()
    user_query = state.get("user_query", "").strip()

    if not user_query:
        return {
            "result": {
                "type": "qa",
                "content": "Please enter a question about the document.",
            }
        }

    if not document:
        return {
            "result": {
                "type": "qa",
                "content": "The document is currently empty. Add some content first to ask questions about it.",
            }
        }

    qa_llm = llm(tier="fast")
    response = qa_llm.invoke(
        [
            ("system", QA_NODE_PROMPT),
            (
                "human",
                f"<document>\n{document}\n</document>\n\n<user_query>\n{user_query}\n</user_query>",
            ),
        ]
    )

    answer = response.text.strip() or "I couldn't generate an answer. Please try again."
    return {
        "result": {
            "type": "qa",
            "content": answer,
        }
    }