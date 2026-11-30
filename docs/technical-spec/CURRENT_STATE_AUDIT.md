# CURRENT STATE AUDIT

> Scope: checkout hiện tại; riêng mục “Supabase live preflight” dưới đây là quan sát read-only từ project được xác định ngày 2026-09-24. Mọi dòng `OBSERVED` cần tái kiểm khi code/runtime đổi.

## Quan sát bổ sung 2026-11-30 — sửa lỗi đơ màn hình & xem chi tiết Chat AI

Đã sửa tại commit `504e8cb` (`IMPLEMENTED`): `ChatbotWidget` tự đóng khi chuyển route và khi bấm nút `Xem` (nhả `useDialogFocus`); `InlineMarkdown`/`FormattedChatMessage` thay regex ReDoS khi stream link chưa đóng ngoặc bằng bộ quét cân bằng tuyến tính $O(N)$ dùng chung; `getPlaceById` và `generateStaticParams` hợp nhất `canonical_id` từ `places.canonical.json` sau bước merge DB (giải quyết tra cứu `chua-xa-ton` mà không thay đổi trạng thái xác minh canonical). Kiểm chứng cục bộ: `52/52` tests pass trên 5 suites liên quan, `tsc --noEmit` `0` errors, `eslint` 5 file source `0` errors (`20` pre-existing warnings). Chưa chạy `npm run build` hay kiểm chứng trình duyệt/production Vercel sau push; readiness tổng thể và các gate còn lại giữ nguyên trạng thái chưa nâng claim.

## Quan sát bổ sung 2026-10-23 — lượt UI hợp nhất

Catalog card/filter/feedback và inline markdown đã hội tụ; retry/empty, metadata ảnh/review/amenity, culture missing rating và nhãn lịch tham khảo có sửa local. 46 tests (11 mới), TypeScript/build 181/181 pass, lint 0 errors/44 warnings. **Readiness vẫn chưa nghiệm thu; canonical 1 verified.** G2/source approval và browser acceptance được gom trong [một hồ sơ evidence](UI_UX_CONSOLIDATED_CLOSEOUT_2026_10_23.md); không có browser/staging/live-source proof mới, không thay data/schema/quyền/AI routing hoặc quyết định owner.

## Quan sát bổ sung 2026-10-23 — data trust UI containment

Phần UI `UX-FOLLOWUP-DATA-TRUST` implemented: loại record food có subtype conflict khỏi listing/nearby; không suy giờ/giá/rating/review count/amenities/menu; fallback ảnh là placeholder trung tính. Public SOS/home/detail/footer/PDF không còn công bố local contacts đang mâu thuẫn, dùng chung các tổng đài quốc gia vốn có và trạng thái đang đối chiếu. **Canonical vẫn 1 verified; source/canonical/schema/AI routing không đổi.** 91 combined tests, lint 37 source files 0 errors/132 warnings, build+TS 181/181 pass. Không có browser/staging/live-call proof; G2/data owner, AI/offline SOS và nhiều narrative/source claims còn mở. [Evidence/giới hạn](PUBLIC_DATA_TRUST_EVIDENCE_2026_10_23.md); không nâng readiness hoặc chọn một bộ số địa phương làm truth mới.

## Quan sát bổ sung 2026-10-23 — consent follow-up local

`UX-FOLLOWUP-CONSENT`: chỉ granted được lưu/tải history; shared request giữ consent ở stream/fallback; hiệu lực anonymous trước ownership khi chưa granted, audit helper cũng bị chặn; hai UI dùng chung state lifecycle/controls và chặn late response. 58 targeted tests pass với DB/provider fixtures, hook harness/SSR; lint 0 errors, production build + TS 181/181 pass. [Evidence và rủi ro](CHAT_CONSENT_BOUNDARY_EVIDENCE_2026_10_23.md) phân biệt rõ không có browser/staging/DB live proof, không đảm bảo thu hồi write đã commit hoặc provider-side retention. Antigravity canceled không có review result. Data trust/SOS và readiness tổng thể còn mở; các mô tả lỗi consent ngày 2026-10-20 bên dưới là lịch sử.

## Quan sát bổ sung 2026-10-23 — build follow-up local

`UX-FOLLOWUP-BUILD`: browser-safe shared UUID generator và search helper đã triển khai; gỡ Next extra exports. 36 targeted tests, tsc, ESLint (0 errors), webpack và Turbopack build 181/181 pass trong working tree hiện tại. Turbopack CSS subprocess lỗi với cache cũ; tạo lại `.next` và build xác nhận sau dọn diagnostics đều pass. Chưa xác định cơ chế hỏng cache ban đầu; không đổi bundler/config/dependency. Browser recheck bị tool URL policy từ chối, không có runtime map evidence mới. Consent/data trust/SOS vẫn mở; không nâng claim production readiness. Chi tiết ở [UI/UX audit](UI_UX_READINESS_AUDIT_2026_10_20.md).

## Quan sát bổ sung 2026-10-20 — UI/UX local

[UI/UX Readiness Audit](UI_UX_READINESS_AUDIT_2026_10_20.md) ghi các sửa UI `IMPLEMENTED` và behavior local đã quan sát ở 390×844/1440×900. Chưa đủ evidence nghiệm thu sẵn sàng dùng: còn consent `unset` đi nhánh granted ở client, nguồn/contact SOS cần đối chiếu và pipeline build/type-check chưa pass. Lượt `tsc` sau sinh Next types fail 3 extra exports; webpack fail `node:crypto` import vào client; Turbopack CSS subprocess fail. Các import/export liên quan đã có ở HEAD trước sửa UI, chưa chạy baseline build checkout riêng. Không suy từ audit local sang production hiện hành hoặc đổi quyết định owner G4.

## Trục trách nhiệm

**Hệ thống chỉ được đưa thông tin du lịch hoặc SOS mà người dùng có thể tin để hành động khi dữ liệu có nguồn/xác minh rõ ràng; mọi thay đổi persistent vào dữ liệu, tri thức AI hoặc cấu hình phải đi qua authorization server-side và database policy.**

## Facts, claims và verdict

| Claim / boundary | Evidence hiện tại | State | Verdict |
|---|---|---|---|
| Admin mutation chỉ dành cho admin hợp lệ | Kill-switch middleware fail-closed cho non-auth mutations đã có; cookie/token tự chế và route-level authorization/RLS vẫn chưa hoàn tất | `IMPLEMENTED` | Containment P01-000 đạt; full control vẫn cần P01-A/P02-B |
| Anonymous không thể đọc/ghi dữ liệu nhạy cảm | Nhiều migration grant/policy anon cho chat, cache, config hoặc knowledge | `OBSERVED` | Không đạt; remediation P02 |
| Server chỉ fetch URL an toàn | Scraper nhận URL request rồi server fetch, thiếu network allowlist | `OBSERVED` | Không đạt; remediation P01-B |
| UI, DB, RAG có một master data | Các dataset hiện có số lượng/ID/commune không khớp | `DISPUTED` | Không được claim count; remediation P03 |
| Python AI core là production runtime | Vercel build đi qua `frontend`; deployment Python chưa có evidence | `UNVERIFIED` | Không được claim active runtime |
| Chat chỉ lưu local / RLS nghiêm ngặt | API/migration cho thấy persistence và policy mâu thuẫn | `OBSERVED` | Privacy claim cần sửa; remediation P05 |
| SOS và địa giới hiện hành | Rule/data cũ mâu thuẫn nguồn hành chính 2025 | `DISPUTED` | Chờ G1 và source review |

## Supabase live preflight — 2026-09-24

Project ref `knmlbwsmfljlabhvqfid` khớp cấu hình local. `public.admin_users` tồn tại, `id bigint` là primary key. Preflight thấy hai policy `admin_users_anon_select` (`USING true`) và `admin_users_anon_insert` (`WITH CHECK true`), cùng table grants cho `anon`/`authenticated`; `anon` có thể SELECT cột `password`. Không đọc giá trị credential.

**Remediation live 2026-09-24:** migration `20260924083656_admin_users_rls_lockdown` đã xóa hai policy và thu hồi table grants của client roles. Post-check: policy count 0; `anon` SELECT/INSERT/UPDATE/DELETE false; `authenticated` SELECT/INSERT false; `service_role` SELECT/UPDATE true; admin row count 1→1. REST GET `admin_users?select=id` bằng anon key nhận 401, trong khi public `places?select=id` cùng key nhận 200 (không in response body). Fixture PostgreSQL 15 cho thấy SELECT/INSERT dưới `anon` bị từ chối và service role vẫn đọc được. `VERIFIED` chỉ cho DB permission boundary tại thời điểm kiểm tra; không chứng minh chưa từng có truy cập trái phép, không xác minh login production. P01-003 chưa deploy; chưa có cột session mới. Cần xử lý login fallback, backup và credential rotation.

**Source update P01-005 (local):** login route hiện query `password_hash` qua service role, dùng bcrypt verifier và bỏ `ADMIN_EMAIL`/`ADMIN_PASSWORD` cùng anon-key fallback. Route test với Supabase HTTP fixture chứng minh positive/negative/env fallback/missing-key behavior. Source chưa deploy; cột hash và credential thật chưa cutover; không nâng claim production authentication.

**Source update P01-006 (local):** login route hiện phát token CSPRNG 32 byte, lưu chỉ SHA-256 hash + thời gian 8h bằng DB update có điều kiện, và chỉ cấp cookie sau write thành công. Test âm xác nhận write lỗi/no-match/thiếu ID không cấp cookie và session đã lưu không đổi; token sửa không khớp DB hash. Không claim session authorization end-to-end hoặc production.

**Source update P01-007 (local):** login route đặt cookie production `__Host-triton_admin_session` với HttpOnly/Secure/Strict/Path=/8h/no Domain, và local HTTP cookie tên riêng chỉ khi hai env flags xác định rõ; test kiểm cả ba nhánh và legacy cookie expiry. Trang admin login vẫn `trim()` mật khẩu trước khi gửi; ghi P01-030 để sửa byte fidelity trước production cutover.

**Source update P01-008 (local):** `/auth/me` chỉ đọc cookie mới, tra `admin_users` qua SHA-256 hash và re-read `is_active`, role, expiry; cookie cũ/giả/sửa và row invalid đều bị từ chối. Test fixture xác nhận request âm chỉ GET và không thay account state. Logout vẫn chưa thu hồi cookie/session mới (P01-029), các admin API khác chưa dùng guard (P01-009 trở đi), P01-003/account cutover chưa deploy; không nâng claim production auth.

## Những gì chưa được phép tuyên bố

- Production-ready, secure-by-default, RLS strict, canonical 149 POI, current 15-unit boundary.
- Parallel provider race, vector retrieval production, zero-cost/quota/latency guarantee.
- Exact hotline, văn hóa/ẩm thực tuyệt đối nếu chưa có `source_url`, reviewer và `verified_at`.

## Evidence sẽ thay đổi verdict

- G0 xác định runtime public/staging/local và owner.
- Fresh migration replay + RLS matrix pass.
- Canonical manifest G2 có checksum, count và review provenance.
- Negative tests chứng minh unauthorized request không để lại persistent business effect.

Chi tiết task/acceptance: [Atomic Control Ledger](../12_PRODUCTION_REMEDIATION_PLAN.md).
