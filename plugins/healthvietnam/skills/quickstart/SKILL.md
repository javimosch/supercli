---
name: healthvietnam
description: Use this skill when the user wants clinical score calculations, evidence-based health quiz methodologies, or Vietnam medical directory lookups via Health Vietnam's zero-auth HTTP MCP.
---

# healthvietnam Plugin

Zero-auth Streamable HTTP MCP harness for `https://healthvietnam.com/mcp` (`CC-BY-4.0`, strictly educational reference, **Zero-PHI**).

## Commands
- `healthvietnam mcp info` — Fetch MCP endpoint metadata and 12 available tools
- `healthvietnam mcp call --tool calculate_health_metric --arguments '{"tool":"hba1c","inputs":{"a1cPct":6.5},"lang":"en"}'` — Run a deterministic clinical calculator
- `healthvietnam mcp call --tool recommend_clinical_tools --arguments '{"lab_keys":["creatinine","ast","alt","platelets"],"lang":"en"}'` — Match calculators to de-identified lab analytes
