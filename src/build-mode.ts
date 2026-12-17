// The value is defined exactly once in vite.config.ts and replaced at build time.
// Use the literal macro for branches that must be removed from the official artifact.
declare global { const __SD_DEVELOPER_BUILD__: boolean; }
export function isDeveloperBuild():boolean{return __SD_DEVELOPER_BUILD__;}
