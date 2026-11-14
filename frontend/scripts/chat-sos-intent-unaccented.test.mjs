/**
 * ─────────────────────────────────────────────────────────────────────────────
 * AI-FIX-F02: CHAT SOS UNACCENTED DETECTION & FALSE-POSITIVE EXCLUSION SUITE
 * Du Lịch Tri Tôn AI Assistant System
 * 
 * PHẠM VI & MỤC TIÊU NGHIỆM THU (Finding F02 - P0 Blocker):
 * 1. Nhận diện khẩn cấp chính xác đối với tiếng Việt không dấu (e.g. "toi bi ran can").
 * 2. Loại trừ false-positives cho các câu hỏi tham quan / hỏi đường (e.g. "Tìm bệnh viện để tham quan").
 * 3. Bảo đảm cấu trúc payload cứu hộ tách biệt Tổng đài Quốc gia 24/7 và Danh bạ địa phương đang đối chiếu G2.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path, { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import typescript from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const intentRouterPath = path.resolve(__dirname, '../src/lib/ai/intentRouter.ts');
const sosValidatorPath = path.resolve(__dirname, '../src/lib/sosPayloadValidator.ts');

function loadModule(filePath, customResolver = {}) {
  const content = fs.readFileSync(filePath, 'utf8');
  const { outputText } = typescript.transpileModule(content, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const m = { exports: {} };
  const fn = new Function('module', 'exports', 'require', '__dirname', '__filename', outputText);
  fn(
    m,
    m.exports,
    (id) => {
      if (customResolver[id]) return customResolver[id];
      if (id.startsWith('../sosPayloadValidator') || id.endsWith('sosPayloadValidator')) {
        return loadModule(sosValidatorPath, customResolver);
      }
      return {};
    },
    path.dirname(filePath),
    filePath
  );
  return m.exports;
}

const intentMod = loadModule(intentRouterPath);
const sosMod = loadModule(sosValidatorPath);
const { routeQueryIntent, removeVietnameseDiacritics } = intentMod;
const { validateSosMarkdownProvenance, generateCanonicalSosMarkdown } = sosMod;

test('P0-F02: 1. Unaccented Vietnamese Emergency Distress Queries (Tiếng Việt không dấu)', async () => {
  const unaccentedQueries = [
    'toi bi ran can',
    'cuu ho khan cap tai nan xe o doc ta pa',
    'xe toi bi thung lop o deo ta pa cuu voi',
    'bi lac duong trong rung tram',
    'dang co chay rung o nui to',
    'can goi xe cap cuu gap',
    'nga xe te nui o o thum',
    'bi dam xe chay mau nhieu can cuu ho',
    'xe bi het xang giua rung cuu toi voi',
    'sos cuu nan gap',
  ];

  for (const q of unaccentedQueries) {
    const route = routeQueryIntent(q);
    assert.equal(
      route.intent,
      'SOS_EMERGENCY',
      `Truy vấn tiếng Việt không dấu khẩn cấp phải nhận diện là SOS_EMERGENCY: "${q}"`
    );
    assert.ok(route.emergencyPayload, 'Phải có emergencyPayload');
    assert.ok(route.emergencyPayload.includes('115'), 'Payload phải có tổng đài 115');
    assert.ok(route.emergencyPayload.includes('114'), 'Payload phải có tổng đài 114');
  }
});

test('P0-F02: 2. False-Positive Prevention (Loại trừ câu hỏi tham quan / địa chỉ đơn thuần)', async () => {
  const benignInstitutionalQueries = [
    'Tìm bệnh viện để tham quan',
    'Bệnh viện Tri Tôn ở đường nào?',
    'Trụ sở công an huyện ở đâu?',
    'Tôi muốn đến bệnh viện để chụp ảnh check-in',
    'benh vien tri ton o dau',
    'chi duong den benh vien de tham quan',
    'gio lam viec cua cong an huyen',
  ];

  for (const q of benignInstitutionalQueries) {
    const route = routeQueryIntent(q);
    assert.notEqual(
      route.intent,
      'SOS_EMERGENCY',
      `Truy vấn tham quan/địa chỉ thông thường KHÔNG ĐƯỢC kích hoạt nhầm SOS_EMERGENCY: "${q}"`
    );
  }
});

test('P0-F02: 3. Institutional Emergency Distinctions (Kích hoạt SOS khi nhắc cơ quan kèm ngữ cảnh cấp bách)', async () => {
  const emergencyInstitutionalQueries = [
    'Bệnh viện Tri Tôn, tôi cần cấp cứu gấp',
    'Cần gọi xe cấp cứu bệnh viện gấp',
    'Báo công an khẩn cấp có tai nạn giao thông',
    'cong an cuu toi voi bi cuop',
    'can cong an ho tro tai nan',
  ];

  for (const q of emergencyInstitutionalQueries) {
    const route = routeQueryIntent(q);
    assert.equal(
      route.intent,
      'SOS_EMERGENCY',
      `Cơ quan kèm yếu tố cấp bách phải kích hoạt SOS_EMERGENCY: "${q}"`
    );
    assert.ok(route.emergencyPayload);
  }
});

test('P0-F02: 4. Payload Governance & Alignment with UI Containment (Hợp đồng Danh bạ chuẩn tắc)', async () => {
  const markdown = generateCanonicalSosMarkdown();

  // Khẳng định không còn tuyên bố võ đoán dập khuôn "xác minh thực địa 100%"
  assert.equal(
    markdown.includes('xác minh thực địa 100%'),
    false,
    'Tuyệt đối không được tuyên bố võ đoán xác minh thực địa 100% khi danh bạ địa phương chưa có deep proof'
  );

  // Phân tách rõ ràng Tổng Đài Quốc Gia và Danh Bạ Địa Phương
  assert.ok(markdown.includes('Tổng Đài Cứu Hộ Quốc Gia 24/7'), 'Phải làm nổi bật Tổng đài Quốc gia 24/7');
  assert.ok(markdown.includes('Đang Đối Chiếu G2'), 'Phải ghi rõ danh bạ địa phương đang đối chiếu G2');

  // Đầy đủ các đầu số bắt buộc
  assert.ok(markdown.includes('113'), 'Phải có 113');
  assert.ok(markdown.includes('114'), 'Phải có 114');
  assert.ok(markdown.includes('115'), 'Phải có 115');
  assert.ok(markdown.includes('0296.3874.113'), 'Phải có số Công an huyện 0296.3874.113');
  assert.ok(markdown.includes('0296.3874.115'), 'Phải có số TTYT 0296.3874.115');

  // Tuân thủ 100% hợp đồng provenance
  const provenance = validateSosMarkdownProvenance(markdown);
  assert.equal(provenance.isCompliant, true, 'Payload phải tuân thủ hợp đồng provenance');
  assert.equal(provenance.missingCitations.length, 0);
});
