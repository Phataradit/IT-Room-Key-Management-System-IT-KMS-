import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { isValidHttpUrl } from "../lib/notifications/channels.mjs";

const roomCodeRe = /^[A-Za-z0-9-]+$/;
const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;

const roomCreateShape = z.object({
  roomCode: z.string().trim().min(1).max(30).regex(roomCodeRe),
  roomName: z.string().trim().min(1).max(120),
  building: z.string().trim().min(1).max(50),
  floor: z.string().trim().min(1).max(20),
  capacity: z.number().int().min(1).max(1000).nullable().optional(),
});

const issueCreateShape = z.object({
  roomId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(5).max(2000),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
});

const settingsShape = z.object({
  bookingOpenTime: z.string().trim().regex(timeRe),
  bookingCloseTime: z.string().trim().regex(timeRe),
  bookingMaxDurationMinutes: z.number().int().min(30).max(1440),
  webhookUrl: z.string().trim().refine((v) => v === "" || isValidHttpUrl(v)),
}).refine((d) => d.bookingOpenTime < d.bookingCloseTime);

test("room validation rules accept valid room codes and reject invalid inputs", () => {
  assert.equal(roomCreateShape.safeParse({
    roomCode: "251-A",
    roomName: "ห้องคอม 1",
    building: "2",
    floor: "5",
    capacity: 40,
  }).success, true);

  assert.equal(roomCreateShape.safeParse({
    roomCode: "ห้อง 251!",
    roomName: "ห้องคอม",
    building: "2",
    floor: "5",
  }).success, false);

  assert.equal(roomCreateShape.safeParse({
    roomCode: "251",
    roomName: "ห้องคอม",
    building: "2",
    floor: "5",
    capacity: 0,
  }).success, false);
});

test("issue validation rules require title and description length", () => {
  assert.equal(issueCreateShape.safeParse({
    roomId: "room-1",
    title: "แอร์เสีย",
    description: "เปิดไม่ติดตั้งแต่คาบเช้า",
    severity: "HIGH",
  }).success, true);

  assert.equal(issueCreateShape.safeParse({
    roomId: "room-1",
    title: "x",
    description: "ok",
    severity: "HIGH",
  }).success, false);
});

test("system settings validation enforces booking hours ordering and webhook URL", () => {
  assert.equal(settingsShape.safeParse({
    bookingOpenTime: "07:00",
    bookingCloseTime: "21:00",
    bookingMaxDurationMinutes: 240,
    webhookUrl: "https://hooks.example.com/it-kms",
  }).success, true);

  assert.equal(settingsShape.safeParse({
    bookingOpenTime: "21:00",
    bookingCloseTime: "07:00",
    bookingMaxDurationMinutes: 240,
    webhookUrl: "",
  }).success, false);

  assert.equal(settingsShape.safeParse({
    bookingOpenTime: "07:00",
    bookingCloseTime: "21:00",
    bookingMaxDurationMinutes: 240,
    webhookUrl: "ftp://bad.example.com",
  }).success, false);
});
