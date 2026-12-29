"""把霞鶩文楷縮成遊戲用得到的字，輸出 src/ui/fonts/wenkai.woff2。

新增文案後若有字顯示成系統楷體，重跑一次即可：
  pip install fonttools brotli
  npm pack @fontsource/lxgw-wenkai-tc@5 && tar xf fontsource-lxgw-wenkai-tc-*.tgz
  python scripts/subset-font.py package/files
第 6 版的檔案少了全形標點，不要用；跑完「字型沒有的字」應為「無」。
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent


def used_characters() -> set[str]:
    """本地檔案加上各遠端分支的字，尚未合併的內容也先收進來。"""
    text = "".join(p.read_text("utf-8") for p in ROOT.glob("src/**/*") if p.suffix in {".ts", ".json"})
    refs = subprocess.run(["git", "branch", "-r", "--format=%(refname)"], cwd=ROOT, capture_output=True, text=True).stdout.split()
    for ref in refs:
        text += subprocess.run(["git", "grep", "-h", "-I", "", ref, "--", "src"], cwd=ROOT, capture_output=True, text=True).stdout
    return {c for c in text if ord(c) >= 32} | {chr(c) for c in range(32, 127)}


def main() -> None:
    source = Path(sys.argv[1])
    wanted = {ord(c) for c in used_characters()}
    with tempfile.TemporaryDirectory() as folder:
        parts = []
        found: set[int] = set()
        for file in sorted(source.glob("*-400-normal.woff2")):
            font = TTFont(file)
            codes = wanted & set(font.getBestCmap()) - found
            if not codes:
                continue
            found |= codes
            options = subset.Options(layout_features=[], hinting=False)
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=codes)
            subsetter.subset(font)
            for table in ("GSUB", "GPOS", "GDEF", "vhea", "vmtx", "VORG", "BASE", "DSIG"):
                if table in font:
                    del font[table]
            font.flavor = None
            part = Path(folder) / f"{len(parts)}.ttf"
            font.save(part)
            parts.append(str(part))
        merged = Merger().merge(parts)
        merged.flavor = "woff2"
        output = ROOT / "src/ui/fonts/wenkai.woff2"
        merged.save(output)
    missing = "".join(sorted(chr(c) for c in wanted - found if c > 0x2E00))
    print(f"{len(found)} 字，{output.stat().st_size // 1024} KB，字型沒有的字：{missing or '無'}")


main()
