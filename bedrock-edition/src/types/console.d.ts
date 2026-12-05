// 마인크래프트 스크립트 환경에 있는 console (콘텐츠 로그로 나가요)
declare const console: {
  log(...data: unknown[]): void;
  info(...data: unknown[]): void;
  warn(...data: unknown[]): void;
  error(...data: unknown[]): void;
};
