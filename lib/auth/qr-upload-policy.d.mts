import type { UserRole } from "@prisma/client";

export const QR_IMAGE_UPLOAD_ALLOWED_ROLES: readonly [UserRole, UserRole];

export function canUploadQrImage(role?: string | null): boolean;
