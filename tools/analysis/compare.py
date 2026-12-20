from langchain.tools import tool
from pathlib import Path
from pydantic import BaseModel, Field
from typing import(
    List, Tuple, Optional
)
from langchain_core.prompts import ChatPromptTemplate


from tools.analysis.fetch import resolve_document_content as local_document_content
from tools.mcp_client import comparison_input
from tools.documents.search import SEARCH_UNAVAILABLE_MESSAGE
from rag.dedup import default_duplicate_detector
from core.configurations import app_settings, chat_model


async def resolve_document_content(reference: str) -> tuple[str, str]:
    source = app_settings.DOC_ANALYSIS_TOOLS_SOURCE or app_settings.TOOLS_SOURCE
    if source == "mcp":
        return await comparison_input(reference)
    return await local_document_content(reference)

class DocumentComparison(BaseModel):
    summary: str = Field(
        description="High-level overview synthesizing how the two documents compare."
    )
    similarities: List[str] = Field(
        default_factory=list,
        description="Key similarities, common themes, or shared provisions between both documents."
    )
    differences: List[str] = Field(
        default_factory=list,
        description="Key differences, discrepancies, version updates, or conflicting points."
    )
    doc_a_unique_points: List[str]=Field(
        default_factory=list,
        description="Noteworthy poitns, clauses, or facts found exclusively in the first document."
    )
    doc_b_unique_points: List[str] = Field(
        default_factory=list,
        description="Noteworthy points, clauses, or facts found exclusively in the second document."
    )
    conclusion: str = Field(
        default="",
        description="Concluding assessment, synthesis, or actionable takeaway based on the comparison."
    )
    confidence: float = Field(
        description=""
    )


class DocComparisonService:
    def __init__(self):
        self.llm = chat_model
        self.structured_llm=self.llm.with_structured_output(DocumentComparison)
        self.prompt = ChatPromptTemplate.from_messages([
            ("system", """
            You are an expert Document Analysis and comparison Agent.
            Your responsibilities:
            1. Perform an objective, detailed comparative analysis between two documents.
            2. Identify common topics, shared provisions, and alignment between both documents.
            3. Highlight critical discrepancies, modifications, conflicting statements, or missions of details.
            4. Explicitly categorize unique points belonging to each document.
            5.Provide an actionable conclusion/synthesis addressing the user's specific query.
            6. Assign a realistic confidence score (0.0 to 1.0)

            Guidelines:
            - The documents may contain OCR noise, formatting inconsistencies, or extraction artifcats.
            - Analyze only facts supported by the provided text. Do not invent missing information.
            - Focus directly on the user's query or comparison intent.
            """),
            ("human", """User Comparison Query: {query}
            --- DOCUMENT 1: {doc_a_title} ---
            {doc_a_text}
            
            --- DOCUMENT 2: {doc_b_title} ---
            {doc_b_text}""")
        ])


        self.chain = self.prompt | self.structured_llm

    async def compare(
            self,
            query: str,
            doc_a_text:str,
            doc_b_text:str,
            doc_a_title:str = "Document 1",
            doct_b_title:str = "Document 2",
    )->DocumentComparison:
        return await self.chain.ainvoke({
            "query": query or "Compare key points, similarities, and differences between these two documents.",
            "doc_a_text": doc_a_text,
            "doc_b_text": doc_b_text,
            "doc_a_title": doc_a_title,
            "doc_b_title": doct_b_title,
        })

doc_comparison_service = DocComparisonService()



async def compare_documents(
    query: str,
    current_doc:str,
    doc_compare:str
)->Optional[DocumentComparison]:

    if not current_doc or not doc_compare:
        return None

    title_a, text_a = await resolve_document_content(current_doc)
    title_b, text_b = await resolve_document_content(doc_compare)

    if not text_a.strip() or not text_b.strip():
        return None

    return await doc_comparison_service.compare(
        query=query,
        doc_a_text=text_a,
        doc_b_text=text_b,
        doc_a_title=title_a,
        doct_b_title=title_b
    )

class CompareDocumentsInput(BaseModel):
    query: str = Field(
        default="Compare the key points, provisions, similarities, and differences between these two documents.",
        description="Specific question or comparison prompt explaining what aspects to compare."
    )
    
    current_doc: str = Field(
        description="The first document's ID (e.g. '1'), title, or full text."
    )
    doc_compare: str = Field(
        description="The second document's ID (e.g. '2'), title, or full text."
    )
    
@tool("compare_documents", description="Compare two documents to identify similarities, differences, and unique points.", args_schema=CompareDocumentsInput)
async def compare_document_tool(current_doc: str, doc_compare: str, query: str = "Compare these documents.") -> str:
    try:
        title_a, text_a = await resolve_document_content(current_doc)
        title_b, text_b = await resolve_document_content(doc_compare)
    except Exception:
        return SEARCH_UNAVAILABLE_MESSAGE

    if not text_a.strip() or not text_b.strip():
        return "Unable to perform comparison: One or both documents could not be found or have no readable text."

    det_report = default_duplicate_detector.compare_documents(text_a=text_a, text_b=text_b)

    results = await doc_comparison_service.compare(
        query=query,
        doc_a_text=text_a,
        doc_b_text=text_b,
        doc_a_title=title_a,
        doct_b_title=title_b,
    )

    output = [
        f"### Document Comparison Summary: '{title_a}' vs '{title_b}'\n{results.summary}\n",
        "### Mathematical & Algorithmic Similarity Metrics:",
        f"- **MinHash Jaccard Similarity:** {det_report.minhash_jaccard_similarity:.2%}",
        f"- **Token Sort Ratio:** {det_report.token_sort_ratio:.2%}",
        f"- **Token Levenshtein Ratio:** {det_report.token_levenshtein_ratio:.2%}",
        f"- **Deterministic Classification:** {det_report.duplicate_category}\n",
    ]

    if results.similarities:
        output.append("### Key Similarities:")
        output.extend([f"- {item}" for item in results.similarities])
        output.append("")

    if results.differences:
        output.append("### Key Differences:")
        output.extend([f"- {item}" for item in results.differences])
        output.append("")

    if results.doc_a_unique_points:
        output.append(f"### Unique to {title_a}:")
        output.extend([f"- {item}" for item in results.doc_a_unique_points])
        output.append("")

    if results.doc_b_unique_points:
        output.append(f"### Unique to {title_b}:")
        output.extend([f"- {item}" for item in results.doc_b_unique_points])
        output.append("")

    if results.conclusion:
        output.append(f"### Conclusion / Synthesis:\n{results.conclusion}\n")
        output.append(f"*(Confidence: {results.confidence:.2f})*")

    return "\n".join(output)

      
    
