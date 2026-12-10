/**
 * Nén ảnh ngay trên trình duyệt trước khi tải lên: thu về cạnh dài tối đa 1600px, xuất WebP
 * (JPEG nếu trình duyệt không xuất được WebP). Ảnh điện thoại 4–8 MB thường còn 150–400 KB,
 * nên lưu trong cơ sở dữ liệu vẫn nhẹ và trang khách tải nhanh.
 */
export interface Compressed {
  blob: Blob;
  name: string;
  width: number;
  height: number;
}

const MAX_SIDE = 1600;
export const ACCEPT = "image/jpeg,image/png,image/webp";

export async function compressImage(file: File, maxSide = MAX_SIDE): Promise<Compressed> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("UNSUPPORTED_IMAGE");
  // imageOrientation: ảnh chụp dọc từ điện thoại không bị xoay ngang
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
  let blob = await toBlob("image/webp", 0.82);
  let ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await toBlob("image/jpeg", 0.85);
    ext = "jpg";
  }
  if (!blob) throw new Error("COMPRESS_FAILED");
  // Ảnh gốc đã nhỏ hơn bản nén (vd. PNG đơn giản) thì giữ ảnh gốc
  const keepOriginal = scale === 1 && file.size <= blob.size;
  const base = file.name.replace(/\.[^.]+$/, "") || "anh";
  return keepOriginal
    ? { blob: file, name: file.name, width, height }
    : { blob, name: `${base}.${ext}`, width, height };
}

export const fmtBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
