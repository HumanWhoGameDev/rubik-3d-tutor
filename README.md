# Rubik's Cube 3D Tutor & Solver

เว็บแอปสอนแก้รูบิก 3x3 ตั้งแต่ชั้นที่ 1 ถึงชั้นสุดท้ายแบบ Interactive 3D พัฒนาด้วย **TypeScript + React + Vite + Three.js + Tailwind CSS**

## ฟีเจอร์หลัก
- **โหมดสอนแก้ 3D ทีละชั้น (7 ขั้นตอน):** กากบาทขาว → มุมชั้น 1 → ขอบชั้น 2 → กากบาทเหลือง → เรียงขอบ (Sune) → จัดตำแหน่งมุม (Niklas) → พลิกมุมปิดเกม (`R' D' R D`) พร้อมลูกศร 3D บอกทิศทางหมุน, ไฮไลต์ชิ้นเป้าหมาย, ปุ่มถัดไป/ย้อนกลับ/เล่นอัตโนมัติ และปรับความเร็วได้
- **โหมดแก้ไวที่สุด (Kociemba Two-Phase):** คำนวณผ่าน Web Worker ใน ~20 ขั้น
- **ระบบใส่สีทีละหน้า (54 ช่อง):** มีตัวช่วยบอกทิศอ้างอิงรอบหน้า, ล็อกจุดกลาง, ตัวนับสี 9/9 และระบบตรวจจับ Error จริงบนลูกบาศก์ (Corner Twist / Edge Flip / Parity)
- **คลังสูตร & สนามลองรหัสหมุน 3D:** รวมรหัสหมุน (`R, U, F, L, D, B, M, r, x, y, z`) และสูตร Beginner / F2L / OLL / PLL (ครบ 21 สูตร) กดดูแอนิเมชัน 3D ได้ทุกสูตร
- **ตัวจับเวลา (Speedcube Timer):** กด `Spacebar` ค้างแบบ Stackmat, โหมด WCA 15 วินาที, คำนวณ Best / Ao5 / Ao12 พร้อมซิงก์สถิติขึ้น GitHub Gist หรือ Google Sheets

## สถาปัตยกรรม (Cloudflare Frontend + GitHub Backend)
- **Frontend & Edge Functions:** Deploy บน **Cloudflare Pages** (`dist/` + `functions/api/*`)
- **Backend / Catalog / CI/CD:** เก็บโค้ดและคลังสูตรกลาง `data/algorithms.json` บน **GitHub** (ดึงผ่าน `/api/algorithms`) พร้อม GitHub Actions Auto-Deploy
- **Optional Google Sheets Database:** รองรับการส่งสถิติจากตัวจับเวลาเข้า Google Sheet ผ่าน [`docs/google-sheets-webhook.gs`](docs/google-sheets-webhook.gs)

## การรันทดสอบและพัฒนาในเครื่อง
```bash
npm install
npm test        # รัน Unit Test (200+ Random Scrambles & 21 PLLs)
npm run dev     # เปิดโหมดพัฒนา
npm run build   # Build สำหรับ Deploy
```
