# 数据获取与本地MCP

技能包提供分析与交付规则；实时采集需要单独安装开源项目中的 `amazon_local` MCP。项目：https://github.com/H8AB/amazon-product-opportunity-analyst 。技能安装后先确认连接状态，不自动宣称已可联网抓取。

## 首次配置

在用户允许的本机目录取得项目源码，需要 Node.js 22+、Python 3.9+、Google Chrome。在项目 `mcp` 目录执行 `npm ci` 和 `python3 -m pip install -r requirements.txt`。缺少运行环境时说明具体依赖，使用当前宿主提供的合适安装方式。不要复制开发者本机路径。

在WorkBuddy添加本地 stdio MCP 连接器，名称 `amazon_local`，命令为可用 Node 可执行文件，参数是本机项目中 `mcp/src/mcp.mjs` 的绝对路径。可设置 `AMAZON_DATA_DIR` 为私有数据目录，`AMAZON_CHROME_PATH` 指定Chrome，`AMAZON_PYTHON` 指向安装好依赖的Python。新会话调用 `amazon_capabilities` 验证。

## 采集与恢复

依工具实际schema调用，不凭本文臆造参数。能力检查后使用 `amazon_configure_market`、`amazon_validate_market` 设置配送和币种；每站独立浏览器会话。`amazon_research_start` 支持1–9站、每关键词1–20页、有界详情与评论深度。`detailMode=all` 只表示访问此次观察到的全部ASIN，不代表整个亚马逊商品库。

`amazon_research_status` 查看进度，`amazon_research_resume` 恢复中断，`amazon_research_report` 生成HTML/Excel/JSON草稿。使用 `amazon_read_records` 与 `amazon_read_artifact` 读取全部记录及续页；MCP预览截断不代表数据读完。商品详情、类目、榜单等额外入口按 `amazon_capabilities` 返回的工具使用。

保留站点、配送地、币种、URL、ASIN、抓取时间、来源ID及覆盖/失败状态。默认数据在 `mcp/var/`，只在本机保存；研究输出按实际返回路径交付。记录验证码、登录墙、限流及失败页，不绕过访问控制。每个新研究要重新确认上下文，不能以历史九站实测代替当前采集验证。

## 数据边界

可见月购文本只是下限信号，不是准确销量；累计评论不代表产品年龄；商品页面的规格、翻译、防水或AI能力是卖家声称。未经明确汇率与日期不合并不同币种。用户上传的历史表格标明其实际日期和覆盖范围。没有实时MCP时，可以在授权和可用工具范围内处理现有数据，但不能把旧案例当成本轮采集结果。
