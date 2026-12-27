/**
 * Google Apps Script — ตัวรับสถิติจาก Speedcube Timer ผ่าน Cloudflare Pages Function (/api/solves)
 * วิธีใช้:
 * 1. เปิด Google Sheets ใหม่ -> เมนู Extensions (ส่วนขยาย) -> Apps Script
 * 2. วางโค้ดนี้แทนที่โค้ดเดิม แล้วกด Deploy -> New deployment -> Web app
 * 3. ตั้ง Execute as: Me | Who has access: Anyone
 * 4. นำ Web App URL ที่ได้ไปตั้งเป็น Secret ชื่อ GOOGLE_SHEETS_WEBHOOK_URL ใน Cloudflare Pages
 */
function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Timestamp', 'Time (ms)', 'Raw (ms)', 'Penalty', 'Best', 'Ao5', 'Total Solves', 'Scramble']);
  }

  var data = JSON.parse(e.postData.contents);
  sheet.appendRow([
    data.timestamp || new Date().toISOString(),
    data.timeMs,
    data.rawTimeMs,
    data.penalty || 'none',
    data.bestMs || '',
    data.ao5 || '',
    data.totalSolves || 1,
    data.scramble || ''
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
