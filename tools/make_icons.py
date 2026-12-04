"""팩 아이콘(pack_icon.png)을 만들어요: 초록 바탕에 금화 모양."""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SIZE = 128


def make_icon(accent: tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGBA", (SIZE, SIZE), (76, 140, 60, 255))
    d = ImageDraw.Draw(img)
    # 흙 띠
    d.rectangle([0, 96, SIZE, SIZE], fill=(121, 85, 58, 255))
    d.rectangle([0, 92, SIZE, 96], fill=(96, 168, 72, 255))
    # 금화
    d.ellipse([22, 14, 106, 98], fill=(180, 130, 20, 255))
    d.ellipse([28, 20, 100, 92], fill=(250, 205, 60, 255))
    d.ellipse([36, 28, 92, 84], outline=(200, 150, 30, 255), width=4)
    # W 모양 (원화 기호 느낌)
    pts = [(44, 40), (52, 72), (64, 50), (76, 72), (84, 40)]
    d.line(pts, fill=(150, 100, 10, 255), width=6, joint="curve")
    d.line([(42, 54), (86, 54)], fill=(150, 100, 10, 255), width=4)
    # 팩 구분 색 (오른쪽 아래 작은 네모)
    d.rectangle([100, 100, 122, 122], fill=accent + (255,), outline=(40, 40, 40, 255), width=2)
    return img


def main() -> None:
    make_icon((230, 120, 40)).save(ROOT / "addon/behavior_pack/pack_icon.png")
    make_icon((80, 140, 230)).save(ROOT / "addon/resource_pack/pack_icon.png")
    print("pack_icon.png 2개를 만들었어요.")


if __name__ == "__main__":
    main()
