"use client";

import type { ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { BrowserQRCodeReader } from "@zxing/browser";
import { readRoomToken, useQrCameraScanner } from "@/components/qr/use-qr-camera-scanner";

export function QrScannerWithUpload() {
  const router = useRouter();
  const { videoRef, error, setError, isStarting, cameraUnavailable } = useQrCameraScanner({
    allowImageUploadFallback: true,
  });

  async function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const imageUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = imageUrl;
      await image.decode();
      const result = await new BrowserQRCodeReader().decodeFromImageElement(image);
      const token = readRoomToken(result.getText());
      if (!token) {
        setError("QR Code นี้ไม่ใช่รหัสห้อง IT-KMS กรุณาลองอีกครั้ง");
        return;
      }

      router.push(`/scan/${encodeURIComponent(token)}`);
    } catch {
      setError("อ่าน QR Code จากภาพไม่สำเร็จ กรุณาถ่ายภาพให้เห็น QR ชัดเจนแล้วลองอีกครั้ง");
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  return (
    <section className="scanner-card">
      {!cameraUnavailable && (
        <>
          <div className="scanner-frame">
            <video ref={videoRef} className="scanner-video" muted playsInline aria-label="ภาพจากกล้องสำหรับสแกน QR" />
            <div className="scanner-target" aria-hidden="true"><span /></div>
            {isStarting && <div className="scanner-overlay">กำลังเปิดกล้อง...</div>}
          </div>
          <p className="scanner-instruction">วาง QR Code ให้อยู่ในกรอบเพื่อสแกนอัตโนมัติ</p>
        </>
      )}
      {error && <p className="scanner-error" role="alert">{error}</p>}
      <label className="scanner-capture-button">
        {cameraUnavailable ? "ถ่ายภาพหรือเลือกรูป QR Code" : "อัปโหลดไฟล์ภาพ / Vector QR (PNG, JPG, SVG)"}
        <input
          type="file"
          accept="image/*,.svg"
          capture={cameraUnavailable ? "environment" : undefined}
          onChange={handleImageChange}
        />
      </label>
      <p className="scanner-privacy">กล้องทำงานบนอุปกรณ์ของคุณ ภาพไม่ได้ถูกบันทึกหรือส่งไปที่อื่น</p>
    </section>
  );
}
