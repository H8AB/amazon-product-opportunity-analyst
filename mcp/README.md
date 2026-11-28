# Local Amazon MCP

This is the public-page acquisition layer for Amazon Product Opportunity Analyst. See the root README for setup and examples. It is an independent local MCP, not an official Amazon API.

Requirements: Node.js 22+, Python 3.9+, Google Chrome, `openpyxl` and `Pillow`. Run `npm ci` and `python3 -m pip install -r requirements.txt` here. Register `node src/mcp.mjs` as a stdio MCP. Data defaults to `var/`; `AMAZON_DATA_DIR` can select another private directory. Chrome uses the installed Chrome channel or `AMAZON_CHROME_PATH`. The English report exporter produces a portable HTML, Excel and JSON baseline; category-specific recommendations remain the host agent's responsibility.
