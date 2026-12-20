import { KeyCondition, KeyStatus, RoomStatus, RoomType } from "@prisma/client";
import { z } from "zod";

export const roomTypeValues = [
  RoomType.COMPUTER_LAB,
  RoomType.CLASSROOM,
  RoomType.SERVER_ROOM,
  RoomType.STORAGE_ROOM,
  RoomType.OFFICE,
  RoomType.OTHER,
] as const;

export const roomStatusValues = [
  RoomStatus.AVAILABLE,
  RoomStatus.BORROWED,
  RoomStatus.MAINTENANCE,
  RoomStatus.DISABLED,
] as const;

export const keyStatusValues = [
  KeyStatus.AVAILABLE,
  KeyStatus.BORROWED,
  KeyStatus.LOST,
  KeyStatus.DAMAGED,
  KeyStatus.DISABLED,
] as const;

export const keyConditionValues = [
  KeyCondition.GOOD,
  KeyCondition.FAIR,
  KeyCondition.DAMAGED,
] as const;

export const createRoomSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .min(1, "กรุณาระบุรหัสห้อง")
    .max(30, "รหัสห้องต้องไม่เกิน 30 ตัวอักษร")
    .regex(/^[A-Za-z0-9-]+$/, "รหัสห้องใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และขีดกลาง"),
  roomName: z.string().trim().min(1, "กรุณาระบุชื่อห้อง").max(120, "ชื่อห้องต้องไม่เกิน 120 ตัวอักษร"),
  building: z.string().trim().min(1, "กรุณาระบุอาคาร").max(50, "ชื่ออาคารต้องไม่เกิน 50 ตัวอักษร"),
  floor: z.string().trim().min(1, "กรุณาระบุชั้น").max(20, "ข้อมูลชั้นต้องไม่เกิน 20 ตัวอักษร"),
  roomType: z.enum(roomTypeValues).default(RoomType.CLASSROOM),
  capacity: z
    .union([z.number().int().min(1).max(1000), z.null(), z.undefined()])
    .transform((v) => (v === undefined ? null : v)),
  description: z.string().trim().max(500).nullable().optional(),
  status: z.enum([RoomStatus.AVAILABLE, RoomStatus.MAINTENANCE, RoomStatus.DISABLED]).default(RoomStatus.AVAILABLE),
  teacherIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export const updateRoomSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .min(1, "กรุณาระบุรหัสห้อง")
    .max(30, "รหัสห้องต้องไม่เกิน 30 ตัวอักษร")
    .regex(/^[A-Za-z0-9-]+$/, "รหัสห้องใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และขีดกลาง")
    .optional(),
  roomName: z.string().trim().min(1, "กรุณาระบุชื่อห้อง").max(120).optional(),
  building: z.string().trim().min(1, "กรุณาระบุอาคาร").max(50).optional(),
  floor: z.string().trim().min(1, "กรุณาระบุชั้น").max(20).optional(),
  roomType: z.enum(roomTypeValues).optional(),
  capacity: z
    .union([z.number().int().min(1).max(1000), z.null()])
    .optional(),
  description: z.string().trim().max(500).nullable().optional(),
  status: z.enum(roomStatusValues).optional(),
  teacherIds: z.array(z.string().trim().min(1)).max(20).optional(),
});

export const createRoomKeySchema = z.object({
  keyCode: z
    .string()
    .trim()
    .min(1, "กรุณาระบุรหัสกุญแจ")
    .max(40, "รหัสกุญแจต้องไม่เกิน 40 ตัวอักษร"),
  keyName: z.string().trim().min(1, "กรุณาระบุชื่อกุญแจ").max(100, "ชื่อกุญแจต้องไม่เกิน 100 ตัวอักษร"),
  status: z.enum(keyStatusValues).default(KeyStatus.AVAILABLE),
  condition: z.enum(keyConditionValues).default(KeyCondition.GOOD),
});

export const updateRoomKeySchema = z.object({
  keyName: z.string().trim().min(1, "กรุณาระบุชื่อกุญแจ").max(100).optional(),
  status: z.enum(keyStatusValues).optional(),
  condition: z.enum(keyConditionValues).optional(),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type CreateRoomKeyInput = z.infer<typeof createRoomKeySchema>;
export type UpdateRoomKeyInput = z.infer<typeof updateRoomKeySchema>;
