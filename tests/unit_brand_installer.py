# -*- coding: utf-8 -*-
"""品牌安装器校验回归：资源缺失时必须返回结构化错误，不能抛 FileNotFoundError。"""
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import brand_installer as B  # noqa: E402


def main():
    theme, source = B.resolve_theme(str(ROOT / "data" / "themes" / "base.json"), None)
    with tempfile.TemporaryDirectory(prefix="we_brand_test_") as tmp:
        out = Path(tmp) / "brand"
        B.build_assets(theme, source, out)
        errors = B.verify_assets(out, theme)
        assert not errors, f"正常品牌包校验失败: {errors}"

        (out / B.INSTALLER_HEADER_BMP).unlink()
        errors = B.verify_assets(out, theme)   # 修复前这里会 FileNotFoundError
        assert any("installerHeader.bmp" in e and "缺失" in e for e in errors), errors
        print("brand installer verify missing asset: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
