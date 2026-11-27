/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_OPENAQ_API_KEY?: string;
  readonly VITE_DATA_GOV_IN_API_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
declare module '@fontsource-variable/inter';
