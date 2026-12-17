// Single build-time definition. Use the constant for developer-only code that
// must be removed from official bundles, and the function for runtime callers.
export const DEVELOPER_BUILD=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
export function isDeveloperBuild():boolean{return DEVELOPER_BUILD;}
