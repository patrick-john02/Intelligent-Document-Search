"use client";

import React, { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import Box from "@mui/material/Box";

const REMARK_PLUGINS = [remarkGfm];

const MARKDOWN_COMPONENTS: Components = {
  // open links in a new tab
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  // Keep native <table> semantics inside a keyboard-scrollable wrapper (WCAG 2.1.1).
  table: ({ children }) => (
    <Box className="md-table-scroll" tabIndex={0} role="region" aria-label="Table">
      <table>{children}</table>
    </Box>
  ),
};

// Renders the assistant's Markdown (bold, lists, headings, tables, code) with MUI theme styles.
// react-markdown does NOT render raw HTML by default, so model output can't inject scripts.
const MarkdownMessage = memo(function MarkdownMessage({ text }: { text: string }) {
  return (
    <Box
      sx={(theme) => {
        const palette = (theme.vars || theme).palette;
        return {
          fontSize: "0.92rem",
          lineHeight: 1.7,
          color: "text.primary",
          wordBreak: "break-word",
          minWidth: 0,
          "& p": { my: 0.85 },
          "& > :first-of-type": { mt: 0 },
          "& > :last-child": { mb: 0 },
          "& ul, & ol": { pl: 2.75, my: 0.85 },
          "& li": { my: 0.35 },
          "& h1": { fontSize: "1.12rem", fontWeight: 700, mt: 1.75, mb: 0.75 },
          "& h2": { fontSize: "1.04rem", fontWeight: 700, mt: 1.5, mb: 0.65 },
          "& h3, & h4": { fontSize: "0.96rem", fontWeight: 700, mt: 1.25, mb: 0.5 },
          "& .md-table-scroll": {
            overflowX: "auto",
            maxWidth: "100%",
            my: 1.25,
            borderRadius: 1,
            "&:focus-visible": {
              outline: `2px solid ${palette.primary.main}`,
              outlineOffset: "2px",
            },
          },
          "& table": {
            borderCollapse: "collapse",
            fontSize: "0.84rem",
            width: "100%",
          },
          "& th, & td": {
            border: `1px solid ${palette.divider}`,
            px: 1.25,
            py: 0.75,
            textAlign: "left",
            verticalAlign: "top",
            wordBreak: "normal",
            overflowWrap: "break-word",
          },
          "& tr > :first-of-type": {
            whiteSpace: { xs: "normal", sm: "nowrap" },
            maxWidth: { xs: "none", sm: 240 },
          },
          "& tbody tr:hover": { bgcolor: "action.hover" },
          "& th": { bgcolor: "action.hover", fontWeight: 700 },
          "& code": {
            fontFamily: "monospace",
            fontSize: "0.82rem",
            px: 0.5,
            py: 0.15,
            borderRadius: 0.75,
            bgcolor: "action.hover",
          },
          "& pre": {
            p: 1.5,
            borderRadius: 1.5,
            border: `1px solid ${palette.divider}`,
            overflowX: "auto",
            bgcolor: "action.hover",
          },
          "& pre code": { p: 0, bgcolor: "transparent" },
          "& blockquote": {
            borderLeft: `3px solid ${palette.info.main}`,
            bgcolor: "action.hover",
            px: 1.5,
            py: 1,
            borderRadius: 1,
            ml: 0,
            my: 1,
            color: "text.primary",
            "& p": { m: 0 },
          },
          "& a": { color: "primary.main", textDecoration: "underline", textUnderlineOffset: "2px" },
          "& hr": { border: 0, borderTop: `1px solid ${palette.divider}`, my: 1.5 },
        };
      }}
    >
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS}>
        {text}
      </ReactMarkdown>
    </Box>
  );
});

export default MarkdownMessage;