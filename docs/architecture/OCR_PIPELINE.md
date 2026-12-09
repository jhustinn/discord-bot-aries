# 👁️ Dual-Engine PHP OCR Pipeline

Implemented natively in PHP inside [`app/Services/OcrService.php`](../../app/Services/OcrService.php), the OCR pipeline extracts Modern Warships player profile telemetry and end-of-battle scoreboard damage without requiring any Node.js or Python sidecar.

---

## ⚙️ Pipeline Flow

```mermaid
flowchart TD
    IMG["Discord Attachment (Image Binary)"] --> Check{"GEMINI_API_KEY configured?"}
    Check -->|Yes| Gemini["Primary: Google Gemini 1.5 Flash Vision REST"]
    Check -->|No| OcrSpace["Fallback: OCR.space Engine 2"]
    Gemini -->|Success| Parse["Structured Parser & Ship DB Lookup"]
    Gemini -->|Error / Quota| OcrSpace
    OcrSpace --> Parse
    Parse --> DB["Eloquent Save (VerificationTicket / RankHistory / BattleRecord)"]
```

---

## 1. Profile & Seasonal Rank Extraction (`extractProfile`)
Used by:
- Open ticket screenshot uploads (`open-ticket-*`)
- `/rank-check` slash command

Extracts:
- **Player Name**: Preserves Unicode symbols (`Ψ`, `Ω`, `Σ`, brackets, non-Latin scripts) and strips UI noise.
- **Player ID**: Hexadecimal or numeric Modern Warships Account ID.
- **Player Level**: Validated in range `1–100`.
- **Current Rank, Best Rank, Season Number & Rank Points**.

---

## 2. Scoreboard Damage Extraction (`extractScoreboard`)
Used by:
- `/record-submit` slash command
- Automatic `#submissions` channel listener

Extracts:
- **Damage Dealt**: Validated within `200,000 – 15,000,000` (or explicit slash command override).
- **Ship Name & Ship Class**: Matched directly against the live `ships` PostgreSQL table (`App\Models\Ship`) via exact name, alias array, or substring match.
- **Kills, Assists & Map Name** (`Lost City`, `Arctic`, `Storm`, `Greenland`, etc.).
- Automatically evaluates `is_ship_record` via [`BattleRecordService.php`](../../app/Services/BattleRecordService.php).
