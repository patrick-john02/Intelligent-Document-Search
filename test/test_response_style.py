import pytest

from agents.context import SUPERVISOR_SYSTEM_PROMPT
from agents.doc_analysis_agent.context import DOC_ANALYSIS_SYSTEM_PROMPT
from agents.records_agent.context import RECORDS_SYSTEM_PROMPT
from agents.reporting_agent.context import REPORTING_SYSTEM_PROMPT
from agents.researcher_agent.context import RESEARCHER_SYSTEM_PROMPT
from agents.response_style import RESPONSE_STYLE_GUIDE


@pytest.mark.parametrize(
    "prompt",
    [
        SUPERVISOR_SYSTEM_PROMPT,
        RECORDS_SYSTEM_PROMPT,
        RESEARCHER_SYSTEM_PROMPT,
        DOC_ANALYSIS_SYSTEM_PROMPT,
        REPORTING_SYSTEM_PROMPT,
    ],
    ids=["supervisor", "records", "researcher", "document-analysis", "reporting"],
)
def test_agent_prompt_contains_response_style(prompt: str) -> None:
    assert RESPONSE_STYLE_GUIDE in prompt


def test_report_format_overrides_response_style() -> None:
    prompt = REPORTING_SYSTEM_PROMPT
    override = "For reports, the Report format below overrides the general Response format."
    assert (
        prompt.index(RESPONSE_STYLE_GUIDE) + len(RESPONSE_STYLE_GUIDE)
        <= prompt.index(override)
        < prompt.index("## Report format")
    )
