"""애드온을 하나의 파일로 묶어요: dist/EconomyServer.mcaddon

.mcaddon 파일은 zip 파일이에요. 안에 행동 팩과 리소스 팩 폴더가 들어 있어요.
같은 내용이면 같은 파일이 나오도록 파일 날짜를 고정해요.
"""
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PACKS = {
    "EconomyServer_BP": ROOT / "addon" / "behavior_pack",
    "EconomyServer_RP": ROOT / "addon" / "resource_pack",
}
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def main() -> None:
    DIST.mkdir(exist_ok=True)
    out = DIST / "EconomyServer.mcaddon"
    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, folder in PACKS.items():
            for f in sorted(folder.rglob("*")):
                if not f.is_file():
                    continue
                info = zipfile.ZipInfo(f"{name}/{f.relative_to(folder).as_posix()}", FIXED_TIME)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                z.writestr(info, f.read_bytes())
                count += 1
    print(f"{out.relative_to(ROOT)}: 파일 {count}개, {out.stat().st_size:,}바이트")


if __name__ == "__main__":
    main()
