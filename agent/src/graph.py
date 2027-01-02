from langgraph.graph import END, START, StateGraph
from langgraph.checkpoint.memory import InMemorySaver

from src.nodes.classifier_node import classifier_node
from src.nodes.edit_node import edit_node
from src.nodes.qa import qa_node
from src.schemas.agent_state import AgentState
from src.services.router import router

builder = StateGraph(AgentState)

builder.add_node("classify_intent", classifier_node)
builder.add_node("qa", qa_node)
builder.add_node("edit", edit_node)

builder.add_edge(START, "classify_intent")
builder.add_conditional_edges(
    "classify_intent",
    router,
    {
        "qa": "qa",
        "edit": "edit",
    },
)
builder.add_edge("qa", END)
builder.add_edge("edit", END)

checkpointer = InMemorySaver()
graph = builder.compile(checkpointer=checkpointer)
