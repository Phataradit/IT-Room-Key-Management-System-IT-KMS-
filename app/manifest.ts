import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IT-KMS | ระบบบริหารจัดการกุญแจห้อง",
    short_name: "IT-KMS",
    description: "ระบบบริหารจัดการห้องและการยืม-คืนกุญแจ วิทยาลัยพณิชยการธนบุรี",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#1c3552",
    lang: "th",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    shortcuts: [
      {
        name: "สแกน QR Code",
        short_name: "สแกน QR",
        description: "เปิดกล้องสแกน QR Code เพื่อยืม-คืนห้อง",
        url: "/scan",
      },
      {
        name: "ห้องทั้งหมด",
        short_name: "ห้อง",
        description: "ค้นหาและดูสถานะห้อง",
        url: "/rooms",
      },
    ],
  };
}
