RESPONSE_STYLE_GUIDE: str = """## Response format
Choose the format based on the shape of the answer. If the user or task specifies a format, use it.
When rules overlap, use the rule for the more specific answer type.
- One fact, yes/no, or one location: use 1–2 sentences. Put the key value in **bold** and cite the title and ID (#id).
- Three or more documents with two or more shared attributes: use a Markdown table. Start with ID (#id) and Title, add only attributes relevant to the question, and use at most five columns.
- One or two items, or items with only one attribute: use bullets.
- Summary of one document: start with a one-line gist, then use short `###` sections with bullets.
- Comparison of two or more documents: use a table with attributes as rows and documents as columns, then give a 1–2 sentence conclusion.
- Steps or a procedure: use a numbered list.
- Counts: put the total in **bold** in the first sentence. Add a breakdown table for three or more groups.
- Caveats, OCR noise, or missing data: use a line starting with `> **Note:**`.
- Nothing found or an error: use one plain sentence, without a table or headings.
Avoid headings for answers shorter than about four lines. Keep table cells short, place long quotes outside tables, and avoid nested lists inside cells.
Offer at most one follow-up at the end. Language and citation rules take priority over formatting.
"""
