import { invoke } from "@tauri-apps/api/core";
import { HAS_TAURI } from "./tauri";

/** Never persist credentials in renderer storage when the native keychain fails. */
export async function saveProviderKey(providerId: string, apiKey: string): Promise<void> {
  if (!HAS_TAURI) throw new Error("OS credential storage is only available in the desktop app.");
  await invoke("set_provider_api_key", { providerId, apiKey });
}
