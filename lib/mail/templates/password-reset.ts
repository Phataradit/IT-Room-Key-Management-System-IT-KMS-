function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildPasswordResetEmail(input: {
  recipientName: string;
  resetUrl: string;
  expiresMinutes: number;
}) {
  const safeName = escapeHtml(input.recipientName);
  const safeUrl = escapeHtml(input.resetUrl);
  const subject = "[IT-KMS] ลิงก์ตั้งรหัสผ่านใหม่ (หมดอายุใน " + input.expiresMinutes + " นาที)";

  const text = [
    `สวัสดีคุณ ${input.recipientName}`,
    "",
    "ระบบ IT-KMS (วิทยาลัยพณิชยการธนบุรี) ได้รับคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีของคุณ",
    `กรุณาเปิดลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ครั้งเดียวและหมดอายุใน ${input.expiresMinutes} นาที):`,
    input.resetUrl,
    "",
    "หากคุณไม่ได้เป็นผู้ส่งคำขอนี้ สามารถละเว้นอีเมลฉบับนี้ได้ รหัสผ่านเดิมของคุณจะยังไม่ถูกเปลี่ยนแปลง",
    "",
    "IT Room Key Management System · วิทยาลัยพณิชยการธนบุรี",
  ].join("\n");

  const html = `
  <div style="font-family: 'Noto Sans Thai', 'Segoe UI', Arial, sans-serif; line-height: 1.65; color: #172b4d; max-width: 560px; margin: 0 auto; padding: 20px;">
    <h2 style="margin: 0 0 12px; color: #1c3552;">ตั้งรหัสผ่านใหม่ · IT-KMS</h2>
    <p style="margin: 0 0 12px;">สวัสดีคุณ <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 16px;">
      ระบบได้รับคำขอรีเซ็ตรหัสผ่านสำหรับบัญชี IT-KMS ของคุณ กรุณากดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่
      (ลิงก์นี้ใช้ได้เพียงครั้งเดียว และจะหมดอายุภายใน <strong>${input.expiresMinutes} นาที</strong>):
    </p>
    <p style="margin: 0 0 20px;">
      <a href="${safeUrl}" style="display: inline-block; padding: 12px 20px; border-radius: 8px; background: #2363c8; color: #ffffff; text-decoration: none; font-weight: 600;">
        ตั้งรหัสผ่านใหม่
      </a>
    </p>
    <p style="margin: 0 0 12px; font-size: 13px; color: #5c6f84;">
      หรือคัดลอกลิงก์นี้ไปเปิดในเบราว์เซอร์:<br />
      <a href="${safeUrl}" style="color: #2363c8; word-break: break-all;">${safeUrl}</a>
    </p>
    <hr style="border: 0; border-top: 1px solid #e5ebf2; margin: 20px 0;" />
    <p style="margin: 0; font-size: 12px; color: #64748b;">
      หากคุณไม่ได้เป็นผู้ขอรีเซ็ตรหัสผ่าน สามารถละเว้นอีเมลฉบับนี้ได้ทันที
    </p>
  </div>`;

  return { subject, html, text };
}

export function buildPasswordChangedEmail(input: {
  recipientName: string;
  changedAtLabel: string;
  ipAddress?: string;
}) {
  const safeName = escapeHtml(input.recipientName);
  const safeTime = escapeHtml(input.changedAtLabel);
  const safeIp = escapeHtml(input.ipAddress ?? "ไม่ทราบ");
  const subject = "[IT-KMS] แจ้งเตือนการเปลี่ยนรหัสผ่านสำเร็จ";

  const text = [
    `สวัสดีคุณ ${input.recipientName}`,
    "",
    "รหัสผ่านบัญชี IT-KMS ของคุณถูกตั้งค่าใหม่เรียบร้อยแล้ว",
    `เวลา: ${input.changedAtLabel}`,
    `IP Address: ${input.ipAddress ?? "ไม่ทราบ"}`,
    "",
    "ระบบได้ออกจากระบบในอุปกรณ์ทั้งหมดที่เคยเข้าสู่ระบบไว้แล้ว เพื่อความปลอดภัย",
    "หากคุณไม่ได้เป็นผู้ดำเนินการ กรุณาติดต่อเจ้าหน้าที่ห้อง IT ทันที",
  ].join("\n");

  const html = `
  <div style="font-family: 'Noto Sans Thai', 'Segoe UI', Arial, sans-serif; line-height: 1.65; color: #172b4d; max-width: 560px; margin: 0 auto; padding: 20px;">
    <h2 style="margin: 0 0 12px; color: #1c3552;">ตั้งรหัสผ่านใหม่สำเร็จ · IT-KMS</h2>
    <p style="margin: 0 0 12px;">สวัสดีคุณ <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 14px;">
      รหัสผ่านสำหรับบัญชี IT-KMS ของคุณถูกเปลี่ยนแปลงเรียบร้อยแล้ว และระบบได้ออกจากระบบในอุปกรณ์เดิมทั้งหมด
    </p>
    <ul style="margin: 0 0 16px; padding-left: 20px; color: #344b63;">
      <li>เวลาที่เปลี่ยน: ${safeTime}</li>
      <li>IP Address: ${safeIp}</li>
    </ul>
    <p style="margin: 0; font-size: 13px; color: #b91c1c;">
      หากคุณไม่ได้เป็นผู้ดำเนินการ กรุณาติดต่อเจ้าหน้าที่ห้อง IT ทันที
    </p>
  </div>`;

  return { subject, html, text };
}
