const HEADER_ALIASES = {
  studentid: "studentId",
  student_id: "studentId",
  "student id": "studentId",
  code: "studentId",
  id: "studentId",
  รหัสนักศึกษา: "studentId",
  รหัสประจำตัว: "studentId",
  รหัสนักเรียน: "studentId",

  prefix: "prefix",
  title: "prefix",
  คำนำหน้า: "prefix",
  คำนำหน้าชื่อ: "prefix",

  firstname: "firstName",
  first_name: "firstName",
  "first name": "firstName",
  name: "firstName",
  ชื่อ: "firstName",
  ชื่อจริง: "firstName",

  lastname: "lastName",
  last_name: "lastName",
  "last name": "lastName",
  surname: "lastName",
  นามสกุล: "lastName",

  classroom: "classRoom",
  class_room: "classRoom",
  "class room": "classRoom",
  class: "classRoom",
  ห้อง: "classRoom",
  ห้องเรียน: "classRoom",
  กลุ่ม: "classRoom",

  department: "department",
  dept: "department",
  แผนก: "department",
  สาขา: "department",
  สาขาวิชา: "department",

  email: "email",
  emails: "email",
  "e-mail": "email",
  อีเมล: "email",

  username: "username",
  user_name: "username",
  "user name": "username",
  ชื่อผู้ใช้: "username",
};

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9._@-]+$/;

function cleanString(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export function normalizeImportHeader(rawHeader) {
  const cleaned = cleanString(rawHeader)
    .replace(/^\uFEFF/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return HEADER_ALIASES[cleaned] ?? null;
}

/**
 * Parses UTF-8 CSV text (with optional BOM and RFC4180 quoted fields)
 * into a 2D array of trimmed cell strings.
 */
export function parseCsvMatrix(source) {
  const text = String(source ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error("ไฟล์ CSV มีเครื่องหมายคำพูด (\") ที่ยังไม่ได้ปิด");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

export function mapMatrixToRecords(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 2) {
    throw new Error("ไฟล์ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว");
  }

  const headerRow = matrix[0];
  const mappedHeaders = headerRow.map((header) => normalizeImportHeader(header));
  if (!mappedHeaders.some(Boolean)) {
    throw new Error(
      "ไม่พบหัวคอลัมน์ที่รองรับ (เช่น studentId, firstName, lastName, email)",
    );
  }

  const records = [];
  for (let rowIndex = 1; rowIndex < matrix.length; rowIndex += 1) {
    const cells = matrix[rowIndex];
    if (!Array.isArray(cells) || cells.every((cell) => cleanString(cell) === "")) {
      continue;
    }

    const record = { rowNumber: rowIndex + 1 };
    for (let col = 0; col < mappedHeaders.length; col += 1) {
      const key = mappedHeaders[col];
      if (!key) continue;
      const cellValue = cleanString(cells[col]);
      if (cellValue && !record[key]) {
        record[key] = cellValue;
      }
    }
    records.push(record);
  }

  return records;
}

export function parseCsvText(source) {
  return mapMatrixToRecords(parseCsvMatrix(source));
}

export function normalizeImportRows(rawRecords) {
  const seenStudentIds = new Map();
  const seenUsernames = new Map();
  const seenEmails = new Map();

  return rawRecords.map((raw, index) => {
    const rowNumber = typeof raw.rowNumber === "number" ? raw.rowNumber : index + 2;
    const errors = [];
    const warnings = [];

    const rawEmail = cleanString(raw.email).toLowerCase();
    let studentId = cleanString(raw.studentId);
    if (!studentId && rawEmail && rawEmail.includes("@")) {
      studentId = rawEmail.split("@")[0].trim();
    }

    const prefix = cleanString(raw.prefix) || null;
    const firstName = cleanString(raw.firstName);
    const lastName = cleanString(raw.lastName);
    const classRoom = cleanString(raw.classRoom) || null;
    const department = cleanString(raw.department) || null;
    const rawUsername = cleanString(raw.username).toLowerCase();
    const username = rawUsername || studentId.toLowerCase();

    let email = rawEmail;
    let emailIsPlaceholder = false;
    if (!email && studentId) {
      email = `${studentId.toLowerCase()}@student.itkms.local`;
      emailIsPlaceholder = true;
      warnings.push("ไม่มีอีเมลในไฟล์ (ใช้อีเมลชั่วคราว @student.itkms.local)");
    }

    if (!studentId) {
      errors.push("ไม่มีรหัสนักศึกษา (studentId)");
    } else if (studentId.length > 50) {
      errors.push("รหัสนักศึกษายาวเกิน 50 ตัวอักษร");
    }

    if (!firstName) {
      errors.push("ไม่มีชื่อจริง (firstName)");
    } else if (firstName.length > 100) {
      errors.push("ชื่อจริงยาวเกิน 100 ตัวอักษร");
    }

    if (!lastName) {
      errors.push("ไม่มีนามสกุล (lastName)");
    } else if (lastName.length > 100) {
      errors.push("นามสกุลยาวเกิน 100 ตัวอักษร");
    }

    if (!username || username.length < 2) {
      errors.push("ชื่อผู้ใช้ (username) ต้องมีอย่างน้อย 2 ตัวอักษร");
    } else if (!USERNAME_REGEX.test(username)) {
      errors.push("ชื่อผู้ใช้มีอักขระที่ไม่อนุญาต");
    }

    if (!email || !SIMPLE_EMAIL_REGEX.test(email)) {
      errors.push("รูปแบบอีเมลไม่ถูกต้อง");
    }

    if (studentId) {
      const prev = seenStudentIds.get(studentId.toLowerCase());
      if (prev !== undefined) {
        errors.push(`รหัสนักศึกษาซ้ำกับแถวที่ ${prev}`);
      } else {
        seenStudentIds.set(studentId.toLowerCase(), rowNumber);
      }
    }

    if (username) {
      const prev = seenUsernames.get(username);
      if (prev !== undefined) {
        errors.push(`ชื่อผู้ใช้ซ้ำกับแถวที่ ${prev}`);
      } else {
        seenUsernames.set(username, rowNumber);
      }
    }

    if (email) {
      const prev = seenEmails.get(email);
      if (prev !== undefined) {
        errors.push(`อีเมลซ้ำกับแถวที่ ${prev}`);
      } else {
        seenEmails.set(email, rowNumber);
      }
    }

    return {
      rowNumber,
      studentId,
      username,
      email,
      emailIsPlaceholder,
      prefix,
      firstName,
      lastName,
      classRoom,
      department,
      errors,
      warnings,
      valid: errors.length === 0,
    };
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildImportErrorCsv(failedRows) {
  const header = ["rowNumber", "studentId", "username", "firstName", "lastName", "email", "errors"];
  const lines = [header.join(",")];

  for (const row of failedRows) {
    lines.push(
      [
        row.rowNumber ?? "",
        row.studentId ?? "",
        row.username ?? "",
        row.firstName ?? "",
        row.lastName ?? "",
        row.email ?? "",
        Array.isArray(row.errors) ? row.errors.join("; ") : String(row.error ?? ""),
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}`;
}
