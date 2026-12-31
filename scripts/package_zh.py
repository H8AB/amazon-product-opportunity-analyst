"""Package only the reviewed files for the Chinese edition."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
skill = root / "platforms/workbuddy-zh/h8ab-amazon-product-opportunity-analyst-zh"
files = ["README.zh-CN.md", "SKILL.md", "scripts/brief.py"] + [
    "references/" + name + ".md"
    for name in ("ai-glasses-case", "frameworks", "mcp-and-evidence", "quick", "report-experience", "us30")
]
if __name__ == "__main__":
    dst = root / "dist" / "Amazon产品机会分析师-0.1.7.zip"
    dst.parent.mkdir(exist_ok=True)
    with ZipFile(dst, "w", ZIP_DEFLATED) as package:
        for name in sorted(files):
            src = skill / name
            if src.resolve() != src:
                raise ValueError(name)
            info = ZipInfo(skill.name + "/" + name)
            info.external_attr = 0o100644 << 16
            package.writestr(info, src.read_bytes(), compress_type=ZIP_DEFLATED)
    print(dst)
