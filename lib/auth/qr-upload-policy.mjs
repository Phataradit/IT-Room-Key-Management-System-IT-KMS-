export const QR_IMAGE_UPLOAD_ALLOWED_ROLES = Object.freeze(["TEACHER", "ADMIN"]);

export function canUploadQrImage(role) {
  return role === "TEACHER" || role === "ADMIN";
}
