const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";

function compact(value) {
  return value.replace(/[๐-๙]/g, (digit) => String(thaiDigits.indexOf(digit)))
    .replace(/\s+/g, "").replace(/[|()[\]{}]/g, "");
}

export function teacherFromOpenThaiMarkdown(markdown, courseCode, groupCode) {
  const compactCourse = courseCode ? compact(courseCode) : null;
  const compactGroup = groupCode ? compact(groupCode) : null;
  const groupNumber = compactGroup?.match(/[0-9]{1,3}$/)?.[0] ?? null;
  const tableRows = [...markdown.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => match[1]);
  const matches = [];
  for (const row of tableRows) {
    if (compactCourse && !compact(row).includes(compactCourse)) continue;
    const cells = [...row.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)]
      .map((match) => match[1].replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim());
    for (const value of cells) {
      let text = value;
      const compactCell = compact(text);
      if (compactCourse && !compactCell.includes(compactCourse)) continue;
      const hasExactGroup = Boolean(compactGroup && compactCell.includes(compactGroup));
      const hasMatchingGroupNumber = Boolean(groupNumber && [...text.matchAll(/[\p{L}]{1,8}\.?\s*[\p{N}]{1,3}/gu)]
        .some((match) => compact(match[0]).endsWith(groupNumber)));
      if (compactGroup && !hasExactGroup && !hasMatchingGroupNumber) continue;
      text = text.replace(/(?:[๐-๙\d]{5})\s*[-–—]?\s*(?:[๐-๙\d]{4})/g, " ");
      text = text.replace(/[\p{L}]{1,8}\.?\s*[\p{N}]{1,3}/gu, " ");
      const teacher = text.replace(/[\s,;:|/]+/g, " ").trim();
      if (/[\u0E00-\u0E7F]/u.test(teacher) && !/\p{N}/u.test(teacher)) {
        matches.push({ teacher, exact: hasExactGroup, groupNumber: hasMatchingGroupNumber });
      }
    }
  }
  const exactMatches = matches.filter((match) => match.exact);
  const selected = !compactGroup ? matches : exactMatches.length ? exactMatches : matches.filter((match) => match.groupNumber);
  const uniqueNames = [...new Set(selected.map(({ teacher }) => teacher))];
  return uniqueNames.length === 1 ? uniqueNames[0] : null;
}
