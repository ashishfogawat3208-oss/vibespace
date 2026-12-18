/**
 * Resizes and compresses image uploads cleanly in-browser/WebView so large
 * mobile camera photos or empty-MIME Android gallery picks always upload fast.
 */
export async function prepareImageForUpload(
  file: File,
  maxDimension = 1280
): Promise<File> {
  if (file.type === "image/gif" && file.size <= 8 * 1024 * 1024) {
    return file;
  }

  const looksLikeImage =
    file.type.startsWith("image/") ||
    file.type === "" ||
    /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name);

  if (!looksLikeImage) {
    throw new Error("Please select a valid image file.");
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read selected image."));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error("Invalid image dimensions.");
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Image processing unavailable.");
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86)
    );

    if (!blob) {
      throw new Error("Could not optimize image for upload.");
    }

    const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
