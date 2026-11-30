"use server";

import { revalidatePath } from "next/cache";
import { setSetting, getSetting } from "@/lib/settings-store";
import { guardAction } from "@/lib/action-guard";
import { parseUiMode, type UiMode } from "@/ext/ui/focus-nav"; // ext: focus

export async function setUiMode(mode: UiMode) {
  await guardAction("personal");
  await setSetting("ui.mode", parseUiMode(mode)) // ext: focus;
  revalidatePath("/", "layout");
}

export async function getUiMode(): Promise<UiMode> {
  await guardAction("personal");
  const m = await getSetting<UiMode>("ui.mode");
  return parseUiMode(m); // ext: focus
}
