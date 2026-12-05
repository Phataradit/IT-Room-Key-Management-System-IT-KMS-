export type QrMatrixData = {
  moduleCount: number;
  quietZone: number;
  viewBoxSize: number;
  pathData: string;
};

export type RoomQrCardInfo = {
  roomCode: string;
  roomName: string;
  building: string;
  floor: string;
  qrToken: string | null;
};

export function escapeXml(value: unknown): string;
export function normalizeBaseUrl(input: unknown): string;
export function buildRoomScanUrl(baseUrl: unknown, qrToken: string, roomCode: string): string;
export function encodeQrMatrix(value: string, options?: { quietZone?: number }): QrMatrixData;
export function buildRoomQrCardSvg(room: RoomQrCardInfo, qrUrl: string): string;
export function buildRoomQrOnlySvg(qrUrl: string, label?: string): string;
export function buildRoomsQrSheetSvg(
  rooms: RoomQrCardInfo[],
  baseUrl: unknown,
  options?: { columns?: number },
): string;
