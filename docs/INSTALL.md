# Agent setup and connection check

In `mcp/`, run `npm ci` and `python3 -m pip install -r requirements.txt`. Install Google Chrome. Keep `mcp/var/` private. Set `AMAZON_CHROME_PATH` if Chrome is not on Playwright's default channel. Set `AMAZON_PYTHON` if the Python with openpyxl/Pillow is not `python3`.

An MCP JSON form used by many hosts is:

```json
{
  "mcpServers": {
    "amazon_local": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/amazon-product-opportunity-analyst/mcp/src/mcp.mjs"],
      "env": {"AMAZON_DATA_DIR": "/ABSOLUTE/PRIVATE/PATH/amazon-research-data"}
    }
  }
}
```

Use the equivalent stdio MCP entry in Codex, Claude Code or WorkBuddy. Their UI and config locations may change. No separate model API key is needed: the host agent reasons and the MCP supplies data.

1. Ask the agent to call `amazon_capabilities`; expect US, CA, UK, DE, FR, IT, ES, JP, AU.
2. Configure one marketplace with a delivery postcode and verify actual currency. A marketplace domain alone does not prove currency.
3. Run a small bounded study. Inspect `amazon_research_status`, stop reasons and artifact IDs.
4. Open the generated HTML offline and Excel locally. On workbook export failure, check `python3 -c 'import openpyxl, PIL'` in the configured Python environment.

The MCP records public pages only. Captchas, login walls and rate limits are coverage limits, not bypassed.
