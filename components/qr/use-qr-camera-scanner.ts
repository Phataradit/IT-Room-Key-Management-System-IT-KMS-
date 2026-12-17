"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BrowserQRCodeReader } from "@zxing/browser";
import type { IScannerControls } from "@zxing/browser";

export function readRoomToken(value: string): string | null {
  try {
    const url = new URL(value, window.location.origin);
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length >= 2 && segments.at(-2) === "scan") return segments.at(-1) ?? null;
  } catch {
    return null;
  }

  return /^[A-Za-z0-9_-]{24,}$/.test(value) ? value : null;
}

type UseQrCameraScannerOptions = {
  allowImageUploadFallback?: boolean;
};

export function useQrCameraScanner(options?: UseQrCameraScannerOptions) {
  const allowImageUploadFallback = options?.allowImageUploadFallback ?? false;
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [isStarting, setIsStarting] = useState(true);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const retryCamera = useCallback(() => {
    setError("");
    setCameraUnavailable(false);
    setIsStarting(true);
    setRetryCount((count) => count + 1);
  }, []);

  useEffect(() => {
    let active = true;
    let controls: IScannerControls | undefined;
    let stream: MediaStream | undefined;

    if (!window.isSecureContext || typeof navigator.mediaDevices?.getUserMedia !== "function") {
      void Promise.resolve().then(() => {
        if (!active) return;
        setIsStarting(false);
        setCameraUnavailable(true);
        setError(
          allowImageUploadFallback
            ? "เบราว์เซอร์ปิดการใช้กล้องสำหรับที่อยู่ HTTP นี้ กรุณาถ่ายภาพ QR หรือเปิดระบบผ่าน HTTPS"
            : "เบราว์เซอร์ปิดการใช้กล้องสำหรับที่อยู่ HTTP นี้ กรุณาเปิดระบบผ่าน HTTPS เพื่อสแกนด้วยกล้อง",
        );
      });
      return () => {
        active = false;
      };
    }

    const video = videoRef.current;
    if (!video) {
      void Promise.resolve().then(() => {
        if (!active) return;
        setIsStarting(false);
        setCameraUnavailable(true);
        setError("ไม่พบพื้นที่แสดงภาพจากกล้อง กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง");
      });
      return () => {
        active = false;
      };
    }
    const activeVideo = video;

    async function startScanner() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const reader = new BrowserQRCodeReader();
        controls = await reader.decodeFromStream(stream, activeVideo, (result, _decodeError, scannerControls) => {
          controls = scannerControls;
          if (!active || !result) return;

          const token = readRoomToken(result.getText());
          if (!token) {
            setError("QR Code นี้ไม่ใช่รหัสห้อง IT-KMS กรุณาลองอีกครั้ง");
            return;
          }

          active = false;
          scannerControls.stop();
          router.push(`/scan/${encodeURIComponent(token)}`);
        });
        if (active) setIsStarting(false);
        else controls.stop();
      } catch (cause: unknown) {
        if (!active) return;
        setIsStarting(false);
        setCameraUnavailable(true);
        if (cause instanceof DOMException && cause.name === "NotAllowedError") {
          setError(
            allowImageUploadFallback
              ? "ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์แล้วโหลดหน้าใหม่"
              : "ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์แล้วกดลองเปิดกล้องอีกครั้ง",
          );
        } else if (cause instanceof DOMException && cause.name === "NotFoundError") {
          setError(
            allowImageUploadFallback
              ? "ไม่พบกล้องบนอุปกรณ์นี้ กรุณาถ่ายภาพหรือเลือกรูป QR Code"
              : "ไม่พบกล้องบนอุปกรณ์นี้ กรุณาใช้อุปกรณ์ที่มีกล้องเพื่อสแกน QR Code",
          );
        } else if (cause instanceof DOMException && cause.name === "NotReadableError") {
          setError("กล้องกำลังถูกใช้งานโดยแอปอื่น กรุณาปิดแอปที่ใช้กล้องแล้วลองอีกครั้ง");
        } else {
          setError(cause instanceof Error ? `เปิดกล้องไม่สำเร็จ: ${cause.message}` : "เปิดกล้องไม่สำเร็จ กรุณาตรวจสอบสิทธิ์การใช้งานกล้อง");
        }
      }
    }

    void startScanner();

    return () => {
      active = false;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      if (activeVideo.srcObject === stream) activeVideo.srcObject = null;
    };
  }, [allowImageUploadFallback, retryCount, router]);

  return {
    videoRef,
    error,
    setError,
    isStarting,
    cameraUnavailable,
    retryCamera,
  };
}
