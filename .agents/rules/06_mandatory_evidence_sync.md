---
trigger: always_on
---

# RULE 06: BẮT BUỘC CẬP NHẬT SỔ VẾT & BẰNG CHỨNG SAU MỌI THAY ĐỔI CODE

Mọi task có sửa code hoặc cấu hình thực chất (kể cả bugfix ngoài roadmap, UI/UX, AI, API hay DB) **bắt buộc** phải hoàn tất checklist sau **trước khi báo hoàn tất hoặc `git push`**:

1. **Cập nhật 4 tài liệu vết (tối giản, đúng phần bị tác động):**
   - `ACTIVE_TASK.md`: thêm/cập nhật completion record (`Luồng A/B`, `AI route đề xuất`, `AI thực dùng`, phạm vi, kiểm chứng, `Next`).
   - `CHANGELOG.md`: ghi ngày, commit/phạm vi sửa và kiểm chứng thực tế.
   - `docs/13_TWO_STREAM_EXECUTION_BOARD.md`: cập nhật tóm tắt tại mục 1.
   - `docs/technical-spec/CURRENT_STATE_AUDIT.md`: thêm quan sát mới nếu thay đổi hành vi runtime/lookup/security/privacy.
2. **Giữ trung thực trạng thái:** dùng đúng nhãn `IMPLEMENTED` / `VERIFIED` / `DISPUTED`; không tự nâng claim POI/địa giới/readiness khi chưa có nguồn hoặc kiểm chứng tương ứng.
3. **Chạy kiểm chứng trước khi kết thúc:** chạy lại tests liên quan, `tsc --noEmit` / `eslint` (khi sửa code) và các test doc/guardrail liên quan (khi sửa docs), rồi mới báo cáo theo `task-completion-handoff`.
