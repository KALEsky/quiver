#!/usr/bin/env python3
"""把完整的思源宋体（Noto Serif SC，SIL OFL 1.1）裁成一个只含常用字的 woff2。

用法：
    python .dev/fonts/subset-serif.py <完整字体.ttf> <输出.woff2>

为什么要裁：完整字体每个字重 14.8 MB、3 万个字形，装进应用里太重。
这里保留 GB2312 的 6763 个汉字 + 标点 + 拉丁/希腊/西里尔字母 + 常见符号，
单个字重约 1.7 MB；裁不到的生僻字会回落到系统宋体。
依赖：pip install fonttools brotli
"""
import sys

from fontTools import subset


def gb2312_hanzi():
    out = []
    for hi in range(0xB0, 0xF8):
        for lo in range(0xA1, 0xFF):
            try:
                ch = bytes([hi, lo]).decode("gb2312")
            except UnicodeDecodeError:
                continue
            if 0x4E00 <= ord(ch) <= 0x9FFF:
                out.append(ord(ch))
    return out


def charset():
    c = set()
    c |= set(range(0x20, 0x7F))      # ASCII
    c |= set(range(0xA0, 0x180))     # Latin-1 + Latin Extended-A
    c |= set(range(0x370, 0x460))    # 希腊字母、西里尔字母
    c |= set(range(0x2000, 0x206F))  # 通用标点（— … “ ” ‘ ’ • ‰ 等）
    c |= set(range(0x2070, 0x209F))  # 上标、下标
    c |= set(range(0x20A0, 0x20CF))  # 货币符号
    c |= set(range(0x2100, 0x218F))  # 字母式符号、罗马数字
    c |= set(range(0x2190, 0x22FF))  # 箭头、数学运算符
    c |= set(range(0x2460, 0x24FF))  # 带圈数字 ① ② ③
    c |= set(range(0x25A0, 0x25FF))  # 几何图形
    c |= set(range(0x2600, 0x266F))  # 杂项符号 ★ ☆
    c |= set(range(0x2700, 0x27BF))  # 装饰符号 ✓ ✗
    c |= set(range(0x2776, 0x2780))  # ❶ ❷
    c |= set(range(0x3000, 0x303F))  # CJK 符号和标点
    c |= set(range(0x3040, 0x30FF))  # 平假名、片假名
    c |= set(range(0xFE30, 0xFE4F))  # CJK 兼容形式
    c |= set(range(0xFF00, 0xFFEF))  # 全角形式
    c |= set(gb2312_hanzi())         # GB2312 汉字 6763 个
    return c


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, out = sys.argv[1], sys.argv[2]

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.hinting = False
    opts.notdef_outline = True
    opts.name_IDs = ["*"]          # 连同版权与许可信息一起保留
    opts.name_languages = ["*"]

    font = subset.load_font(src, opts)
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=charset())
    sub.subset(font)
    subset.save_font(font, out, opts)

    cmap = font.getBestCmap()
    hz = gb2312_hanzi()
    missing = [chr(u) for u in hz if u not in cmap]
    print(f"{out}: glyphs={font['maxp'].numGlyphs} cmap={len(cmap)} "
          f"GB2312={len(hz) - len(missing)}/{len(hz)} missing={len(missing)}")


if __name__ == "__main__":
    main()
