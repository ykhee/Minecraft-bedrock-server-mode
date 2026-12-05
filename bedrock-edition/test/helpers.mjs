// 테스트 도우미: 컴파일된 스크립트(마인크래프트 API를 쓰지 않는 파일)를 불러와요.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const load = (p) => import(pathToFileURL(path.join(ROOT, "addon/behavior_pack/scripts", p)).href);
