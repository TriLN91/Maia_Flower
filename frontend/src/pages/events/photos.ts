/**
 * Ảnh minh họa trang trí sự kiện (Wikimedia Commons, CC0 / CC BY / CC BY-SA; tác giả và giấy phép
 * ghi ở /credits.html). Đây là ảnh tham khảo phong cách, không phải công trình của shop: shop thay
 * bằng ảnh thật của mình qua Thư viện ảnh trong trang quản trị.
 */
export interface EventPhoto {
  id: string;
  alt: string;
  /** Nhóm sự kiện (slug danh mục) mà ảnh minh họa. */
  cats: string[];
  /** Bề rộng các bản có sẵn, nhỏ tới lớn. Bản lớn nhất là `photo-<id>.webp` nếu có 1200/1280. */
  widths: number[];
  ratio: number; // rộng / cao
}

const DIR = "/assets/img/events";

export const EVENT_PHOTOS: EventPhoto[] = [
  { id: "f196430907", alt: "Sảnh tiệc cưới với bình hoa giữa mỗi bàn tròn", cats: ["tiec-cuoi"], widths: [500, 960, 1280], ratio: 0.67 },
  { id: "f91769130", alt: "Cổng hoa cưới ngoài trời bên hồ nước", cats: ["tiec-cuoi"], widths: [500, 960, 1280], ratio: 1.33 },
  { id: "f202142540", alt: "Mảng hoa hồng đỏ và hồng phấn trang trí tiệc cưới", cats: ["tiec-cuoi"], widths: [500, 960, 1200], ratio: 0.75 },
  { id: "f61711770", alt: "Cô dâu cầm bó hoa hồng phấn", cats: ["tiec-cuoi", "dam-hoi"], widths: [500, 960, 1280], ratio: 1.5 },
  { id: "f89574706", alt: "Hoa cầm tay cô dâu nhiều màu pastel", cats: ["dam-hoi", "tiec-cuoi"], widths: [500, 960, 1280], ratio: 0.67 },
  { id: "f186339139", alt: "Bình hoa hồng trắng và hồng phấn để bàn", cats: ["dam-hoi", "tiec-ky-niem"], widths: [500, 960], ratio: 0.67 },
  { id: "f189498730", alt: "Bình hoa nhỏ trên bàn ăn nhà hàng", cats: ["nha-hang-khach-san"], widths: [500, 960, 1280], ratio: 0.67 },
  { id: "f191851150", alt: "Bình tulip trắng trên bàn trà trong phòng khách", cats: ["nha-hang-khach-san"], widths: [500, 960, 1280], ratio: 0.67 },
  { id: "f193497696", alt: "Bàn tiệc gala trải khăn trắng với hoa giữa bàn", cats: ["su-kien-doanh-nghiep"], widths: [500, 960, 1280], ratio: 1.43 },
  { id: "f164997762", alt: "Sân khấu tiệc cưới viền hoa đỏ và rèm trắng", cats: ["tiec-cuoi", "su-kien-doanh-nghiep"], widths: [500, 960], ratio: 0.75 },
  { id: "f203224707", alt: "Hoa để bàn tông cam đỏ", cats: ["su-kien-doanh-nghiep", "theo-yeu-cau"], widths: [500, 960, 1280], ratio: 1.33 },
  { id: "f183190514", alt: "Cổng hoa đỏ trắng trước lối vào", cats: ["khai-truong", "tiec-cuoi"], widths: [500], ratio: 0.75 },
  { id: "f33919344", alt: "Lẵng hoa vàng đỏ cắm cao", cats: ["khai-truong", "theo-mua"], widths: [500, 960, 1280], ratio: 1.33 },
  { id: "f189923665", alt: "Hoa và trái cây trang trí bàn tiệc ngoài trời", cats: ["tiec-ky-niem"], widths: [500, 960, 1280], ratio: 0.67 },
  { id: "f2405765", alt: "Những bó hoa rum và hồng tông cam", cats: ["tiec-ky-niem", "theo-yeu-cau"], widths: [500, 960], ratio: 0.75 },
  { id: "f192912111", alt: "Bình hoa đồng nội trên bàn gỗ ngoài trời", cats: ["theo-mua", "tiec-ky-niem"], widths: [500, 960, 1280], ratio: 0.67 },
];

const fileFor = (p: EventPhoto, w: number) => (w === p.widths[p.widths.length - 1] && w >= 1200 ? `${DIR}/photo-${p.id}.webp` : `${DIR}/photo-${p.id}-${w}.webp`);
export const photoSrc = (p: EventPhoto, prefer = 960) => fileFor(p, p.widths.filter((w) => w <= prefer).pop() ?? p.widths[0]);
export const photoSrcSet = (p: EventPhoto) => p.widths.map((w) => `${fileFor(p, w)} ${w}w`).join(", ");
/** Ảnh minh họa phù hợp một nhóm sự kiện (không có thì trả cả bộ). */
export const photosFor = (cat?: string) => (cat ? EVENT_PHOTOS.filter((p) => p.cats.includes(cat)) : EVENT_PHOTOS);
