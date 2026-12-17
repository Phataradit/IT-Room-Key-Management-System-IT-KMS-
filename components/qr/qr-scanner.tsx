"use client";

import { useQrCameraScanner } from "@/components/qr/use-qr-camera-scanner";

export function QrScanner() {
  const { videoRef, error, isStarting, cameraUnavailable, retryCamera } = useQrCameraScanner({
    allowImageUploadFallback: false,
  });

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
      {cameraUnavailable && (
        <button type="button" className="scanner-retry-button" onClick={retryCamera}>
          ลองเปิดกล้องอีกครั้ง
        </button>
      )}
      <p className="scanner-privacy">กล้องทำงานบนอุปกรณ์ของคุณ ภาพไม่ได้ถูกบันทึกหรือส่งไปที่อื่น</p>
    </section>
  );
}
