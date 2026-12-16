import { supabase } from "./supabase";

/**
 * Extracts the storage object key from a Supabase public URL and deletes it.
 * Silently ignores external URLs (e.g. Google avatar URLs) or missing paths.
 */
export async function removeStorageFile(
  publicUrl: string | null | undefined,
  bucket: "post-images" | "chat-media"
): Promise<void> {
  if (!publicUrl) return;

  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;

  const rawPath = publicUrl.slice(idx + marker.length).split("?")[0];
  const objectPath = decodeURIComponent(rawPath);
  if (!objectPath) return;

  await supabase.storage.from(bucket).remove([objectPath]);
}
