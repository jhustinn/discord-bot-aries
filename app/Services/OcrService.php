<?php

namespace App\Services;

use App\Models\Ship;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class OcrService
{
    public function __construct(private \App\Services\Discord\BotConfigService $botConfig)
    {
    }

    private const MAPS = [
        'Lost City', 'Arctic', 'Storm', 'Islands of Stone', 'Greenland',
        'Uncompleted Base', 'Two Islands', 'Way of the Dragon', 'Sunken City', 'Sunset',
    ];

    /**
     * Extract Modern Warships player profile & seasonal rank data from screenshot binary.
     */
    public function extractProfile(string $imageBinary, string $mimeType = 'image/png'): array
    {
        $geminiKey = $this->botConfig->get('gemini_api_key');

        if (!empty($geminiKey)) {
            $geminiResult = $this->runGeminiProfileOcr($imageBinary, $mimeType, $geminiKey);
            if ($geminiResult['success']) {
                return $geminiResult;
            }
            Log::warning('Gemini profile OCR failed, falling back to OCR.space', [
                'error' => $geminiResult['error'] ?? 'unknown',
            ]);
        }

        return $this->runOcrSpaceProfile($imageBinary, $mimeType);
    }

    /**
     * Extract raw text & parsed battle scoreboard metrics (damage, ship, kills, assists, map).
     */
    public function extractScoreboard(string $imageBinary, string $mimeType = 'image/png', array $context = []): array
    {
        $geminiKey = $this->botConfig->get('gemini_api_key');
        $rawText = '';

        if (!empty($geminiKey)) {
            $gemini = $this->runGeminiScoreboardOcr($imageBinary, $mimeType, $geminiKey);
            if ($gemini['success']) {
                $rawText = $gemini['rawText'];
                $parsed = $this->parseScoreboardText($rawText, array_merge($context, $gemini['hints'] ?? []));
                return [
                    'success' => true,
                    'rawText' => $rawText,
                    'data' => $parsed,
                ];
            }
        }

        $ocrSpace = $this->callOcrSpaceRaw($imageBinary, $mimeType);
        $rawText = $ocrSpace['rawText'] ?? '';
        $parsed = $this->parseScoreboardText($rawText, $context);

        return [
            'success' => !empty($rawText) || ($parsed['damage'] > 0),
            'rawText' => $rawText,
            'data' => $parsed,
            'error' => $ocrSpace['error'] ?? null,
        ];
    }

    private function runGeminiProfileOcr(string $imageBinary, string $mimeType, string $apiKey): array
    {
        try {
            $prompt = <<<'PROMPT'
Analyze this game screenshot from Modern Warships. Extract the following information EXACTLY as shown in the image, preserving ALL special characters, Unicode characters, and symbols (e.g., Ψ, Ω, Σ):

1. Player Name (after clan tag in brackets like [ARIES], preserve exact characters)
2. Player ID (hexadecimal ID near "Player ID")
3. Player Level (number before "Level")
4. Current Rank (e.g. Diamond 2, Platinum 1, Gold 3, Hero, Legendary, or NOT_FOUND)
5. Best Rank (or NOT_FOUND)
6. Season Number (integer or NOT_FOUND)
7. Rank/Received Points (integer or NOT_FOUND)
8. Title (or NOT_FOUND)

Return ONLY these 8 labeled lines with no markdown or extra text:
NAME: [exact player name or NOT_FOUND]
ID: [player id or NOT_FOUND]
LEVEL: [level number or NOT_FOUND]
CURRENT_RANK: [current rank or NOT_FOUND]
BEST_RANK: [best rank or NOT_FOUND]
SEASON: [season number or NOT_FOUND]
POINTS: [points number or NOT_FOUND]
TITLE: [title or NOT_FOUND]
PROMPT;

            $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={$apiKey}";
            $res = Http::timeout(25)->post($url, [
                'contents' => [
                    [
                        'parts' => [
                            ['text' => $prompt],
                            [
                                'inline_data' => [
                                    'mime_type' => $mimeType ?: 'image/png',
                                    'data' => base64_encode($imageBinary),
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

            if (!$res->successful()) {
                return ['success' => false, 'rawText' => '', 'data' => null, 'error' => 'Gemini HTTP ' . $res->status()];
            }

            $text = $res->json('candidates.0.content.parts.0.text', '');
            if (empty($text)) {
                return ['success' => false, 'rawText' => '', 'data' => null, 'error' => 'Empty Gemini response'];
            }

            $data = $this->parseGeminiProfileResponse($text);
            return [
                'success' => true,
                'rawText' => $text,
                'data' => $data,
            ];
        } catch (\Throwable $e) {
            return ['success' => false, 'rawText' => '', 'data' => null, 'error' => $e->getMessage()];
        }
    }

    private function runGeminiScoreboardOcr(string $imageBinary, string $mimeType, string $apiKey): array
    {
        try {
            $prompt = <<<'PROMPT'
Analyze this Modern Warships end-of-battle scoreboard screenshot. Extract the player's own highlighted row and match summary.
Return ONLY these labeled lines (use NOT_FOUND if unavailable):
SHIP: [exact ship name]
DAMAGE: [damage integer without separators]
KILLS: [kills integer]
ASSISTS: [assists integer]
MAP: [map name]
PLAYER_NAME: [player name]
PLAYER_ID: [16-char hex id or NOT_FOUND]
RAW: [verbatim key text from the scoreboard]
PROMPT;

            $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={$apiKey}";
            $res = Http::timeout(25)->post($url, [
                'contents' => [
                    [
                        'parts' => [
                            ['text' => $prompt],
                            [
                                'inline_data' => [
                                    'mime_type' => $mimeType ?: 'image/png',
                                    'data' => base64_encode($imageBinary),
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

            if (!$res->successful()) {
                return ['success' => false, 'rawText' => '', 'hints' => []];
            }

            $text = $res->json('candidates.0.content.parts.0.text', '');
            $hints = [];

            if (preg_match('/SHIP:\s*(.+)/i', $text, $m) && stripos($m[1], 'NOT_FOUND') === false) {
                $hints['inputShip'] = trim($m[1]);
            }
            if (preg_match('/DAMAGE:\s*([0-9.,\s]+)/i', $text, $m)) {
                $dmg = (int) preg_replace('/[^0-9]/', '', $m[1]);
                if ($dmg > 0) $hints['inputDamage'] = $dmg;
            }
            if (preg_match('/KILLS:\s*(\d+)/i', $text, $m)) {
                $hints['kills'] = (int) $m[1];
            }
            if (preg_match('/ASSISTS:\s*(\d+)/i', $text, $m)) {
                $hints['assists'] = (int) $m[1];
            }
            if (preg_match('/MAP:\s*(.+)/i', $text, $m) && stripos($m[1], 'NOT_FOUND') === false) {
                $hints['mapName'] = trim($m[1]);
            }

            return ['success' => true, 'rawText' => $text, 'hints' => $hints];
        } catch (\Throwable $e) {
            return ['success' => false, 'rawText' => '', 'hints' => []];
        }
    }

    private function callOcrSpaceRaw(string $imageBinary, string $mimeType): array
    {
        try {
            $apiKey = (string) $this->botConfig->get('ocr_api_key', 'helloworld');
            $res = Http::asForm()->timeout(25)->post('https://api.ocr.space/parse/image', [
                'apikey' => $apiKey,
                'base64Image' => 'data:' . ($mimeType ?: 'image/png') . ';base64,' . base64_encode($imageBinary),
                'language' => 'eng',
                'isOverlayRequired' => 'false',
                'OCREngine' => '2',
                'scale' => 'true',
                'isTable' => 'true',
            ]);

            if (!$res->successful()) {
                return ['success' => false, 'rawText' => '', 'error' => 'OCR.space HTTP ' . $res->status()];
            }

            $rawText = (string) $res->json('ParsedResults.0.ParsedText', '');
            return ['success' => !empty($rawText), 'rawText' => $rawText];
        } catch (\Throwable $e) {
            return ['success' => false, 'rawText' => '', 'error' => $e->getMessage()];
        }
    }

    private function runOcrSpaceProfile(string $imageBinary, string $mimeType): array
    {
        $raw = $this->callOcrSpaceRaw($imageBinary, $mimeType);
        if (!$raw['success']) {
            return ['success' => false, 'rawText' => '', 'data' => null, 'error' => $raw['error'] ?? 'OCR failed'];
        }

        $parsed = $this->parseProfileRawText($raw['rawText']);
        return [
            'success' => true,
            'rawText' => $raw['rawText'],
            'data' => $parsed,
        ];
    }

    private function parseGeminiProfileResponse(string $text): array
    {
        $extract = function (string $pattern) use ($text): ?string {
            if (preg_match($pattern, $text, $m)) {
                $val = trim($m[1]);
                if ($val !== '' && stripos($val, 'NOT_FOUND') === false) {
                    return $val;
                }
            }
            return null;
        };

        $playerName = $extract('/NAME:\s*(.+)/i');
        $playerId = $extract('/ID:\s*([0-9A-Fa-f]+)/i');
        $playerId = $playerId ? strtoupper($playerId) : null;
        $levelStr = $extract('/LEVEL:\s*(\d+)/i');
        $playerLevel = $levelStr ? (int) $levelStr : null;
        $currentRank = $extract('/CURRENT_RANK:\s*(.+)/i') ?? 'Unranked';
        $bestRank = $extract('/BEST_RANK:\s*(.+)/i') ?? $currentRank;
        $seasonStr = $extract('/SEASON:\s*(\d+)/i');
        $pointsStr = $extract('/POINTS:\s*(\d+)/i');
        $title = $extract('/TITLE:\s*(.+)/i');

        return [
            'playerId' => $playerId,
            'playerName' => $this->sanitizePlayerName($playerName),
            'playerLevel' => ($playerLevel && $playerLevel >= 1 && $playerLevel <= 100) ? $playerLevel : null,
            'currentRank' => $currentRank,
            'bestRank' => $bestRank,
            'seasonNumber' => $seasonStr ? (int) $seasonStr : null,
            'rankPoints' => $pointsStr ? (int) $pointsStr : 0,
            'clanPoints' => $pointsStr ? (int) $pointsStr : 0,
            'playerTitle' => $title,
            'confidence' => $playerId ? 'high' : ($playerName ? 'medium' : 'low'),
        ];
    }

    public function parseProfileRawText(string $rawText): array
    {
        $lines = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', $rawText))));
        $fullText = implode(' ', $lines);

        $playerId = null;
        if (preg_match('/Player\s*ID\s*([0-9A-Fa-f]{8,16})/i', $fullText, $m)) {
            $playerId = strtoupper($m[1]);
        } elseif (preg_match('/(?:id|player\s*id)[:\s]*(\d{6,12})/i', $fullText, $m)) {
            $playerId = $m[1];
        }

        $playerLevel = null;
        foreach (['/(\d{1,3})\s*Level/i', '/Level\s*(\d{1,3})/i', '/LVL\s*(\d{1,3})/i'] as $pat) {
            if (preg_match($pat, $fullText, $m)) {
                $lvl = (int) $m[1];
                if ($lvl >= 1 && $lvl <= 100) {
                    $playerLevel = $lvl;
                    break;
                }
            }
        }

        $skipWords = ['back', 'title', 'level', 'showcase', 'academy', 'statistics', 'achievements', 'player', 'current', 'best'];
        $playerName = null;

        foreach ($lines as $line) {
            if (preg_match('/[\[\(]([^\]\)]*)[\]\)]\s*(.+)/u', $line, $m)) {
                $candidate = preg_split('/[\s\(\[]+/u', trim($m[2]))[0] ?? '';
                $candidate = $this->sanitizePlayerName($candidate);
                if ($candidate && mb_strlen($candidate) >= 2 && !in_array(strtolower($candidate), $skipWords, true)) {
                    $playerName = $candidate;
                    break;
                }
            }
        }

        $seasonNumber = preg_match('/(?:SEASON|Season)\s*(\d+)/i', $fullText, $m) ? (int) $m[1] : null;
        $rankPoints = preg_match('/Received\s*Points\s*(\d+)/i', $fullText, $m) ? (int) $m[1] : 0;
        $clanPoints = preg_match('/(\d{2,6})\s*\/\s*\d{2,6}/', $fullText, $m) ? (int) $m[1] : 0;

        $currentRank = 'Unranked';
        $bestRank = 'Unranked';
        if (preg_match_all('/\b(Bronze|Silver|Gold|Platinum|Diamond|Hero|Legendary)\s*([1-3]|I|II|III)?\b/i', $fullText, $matches, PREG_SET_ORDER)) {
            if (isset($matches[0])) {
                $currentRank = trim($matches[0][0]);
            }
            if (isset($matches[1])) {
                $bestRank = trim($matches[1][0]);
            } else {
                $bestRank = $currentRank;
            }
        }

        return [
            'playerId' => $playerId,
            'playerName' => $playerName,
            'playerLevel' => $playerLevel,
            'currentRank' => $currentRank,
            'bestRank' => $bestRank,
            'seasonNumber' => $seasonNumber,
            'rankPoints' => $rankPoints ?: $clanPoints,
            'clanPoints' => $clanPoints,
            'playerTitle' => null,
            'confidence' => ($playerId && $currentRank !== 'Unranked') ? 'high' : ($playerId ? 'medium' : 'low'),
        ];
    }

    public function parseScoreboardText(string $rawText, array $context = []): array
    {
        $damage = 0;
        if (!empty($context['inputDamage']) && is_numeric($context['inputDamage'])) {
            $damage = (int) $context['inputDamage'];
        } else {
            if (preg_match_all('/\b([1-9]\d{0,2}(?:[.,]\d{3}){1,2})\b/', $rawText, $m)) {
                foreach ($m[1] as $rawNum) {
                    $val = (int) str_replace(['.', ','], '', $rawNum);
                    if ($val >= 200000 && $val <= 15000000) {
                        $damage = $val;
                        break;
                    }
                }
            }
            if ($damage === 0 && preg_match_all('/\b([1-9]\d{5,7})\b/', $rawText, $m)) {
                foreach ($m[1] as $rawNum) {
                    $val = (int) $rawNum;
                    if ($val >= 200000 && $val <= 15000000) {
                        $damage = $val;
                        break;
                    }
                }
            }
        }

        $shipQuery = !empty($context['inputShip']) ? (string) $context['inputShip'] : $rawText;
        $matchedShip = $this->findShipInDb($shipQuery);

        $shipName = $matchedShip ? $matchedShip->name : (!empty($context['inputShip']) ? (string) $context['inputShip'] : 'Custom Ship');
        $shipClass = $matchedShip ? $matchedShip->class : 'frigates';

        if (!$matchedShip) {
            foreach (array_keys(BattleRecordService::SHIP_CLASSES) as $classSlug) {
                if (stripos($rawText, str_replace('-', ' ', $classSlug)) !== false || stripos($rawText, $classSlug) !== false) {
                    $shipClass = $classSlug;
                    break;
                }
            }
        }

        $playerId = preg_match('/\b([0-9A-Fa-f]{16})\b/', $rawText, $m) ? strtoupper($m[1]) : null;
        $playerName = $context['discordUsername'] ?? 'Unknown Sailor';
        if (preg_match('/[\[\(]([^\]\)]*)[\]\)]\s*([A-Za-z0-9_.\-]+)/u', $rawText, $m)) {
            $playerName = trim($m[2]);
        }

        $kills = isset($context['kills'])
            ? (int) $context['kills']
            : (preg_match('/(?:Destructions|Kills)[:\s]*(\d+)/i', $rawText, $m) ? (int) $m[1] : 0);

        $assists = isset($context['assists'])
            ? (int) $context['assists']
            : (preg_match('/Assists[:\s]*(\d+)/i', $rawText, $m) ? (int) $m[1] : 0);

        $mapName = $context['mapName'] ?? 'Unknown Map';
        if ($mapName === 'Unknown Map') {
            foreach (self::MAPS as $map) {
                if (stripos($rawText, $map) !== false) {
                    $mapName = $map;
                    break;
                }
            }
        }

        return [
            'damage' => $damage,
            'shipName' => $shipName,
            'shipClass' => $shipClass,
            'playerId' => $playerId,
            'playerName' => $playerName,
            'kills' => $kills,
            'assists' => $assists,
            'mapName' => $mapName,
            'confidence' => ($damage > 0 && $matchedShip) ? 'high' : ($damage > 0 ? 'medium' : 'low'),
        ];
    }

    public function findShipInDb(string $query): ?Ship
    {
        $clean = strtolower(trim($query));
        if ($clean === '') {
            return null;
        }

        $ships = Ship::where('is_active', true)->get();

        // 1. Exact name match
        foreach ($ships as $ship) {
            if (strtolower($ship->name) === $clean) {
                return $ship;
            }
        }

        // 2. Exact alias match
        foreach ($ships as $ship) {
            foreach ((array) ($ship->aliases ?? []) as $alias) {
                if (strtolower((string) $alias) === $clean) {
                    return $ship;
                }
            }
        }

        // 3. Substring match (name or alias inside OCR text)
        foreach ($ships as $ship) {
            $nameLower = strtolower($ship->name);
            if (strlen($nameLower) >= 4 && (str_contains($clean, $nameLower) || str_contains($nameLower, $clean))) {
                return $ship;
            }
            foreach ((array) ($ship->aliases ?? []) as $alias) {
                $aliasLower = strtolower((string) $alias);
                if (strlen($aliasLower) >= 3 && str_contains($clean, $aliasLower)) {
                    return $ship;
                }
            }
        }

        return null;
    }

    public function sanitizePlayerName(?string $name): ?string
    {
        if (!$name) {
            return null;
        }
        $clean = preg_replace('/#\d*$/', '', trim($name));
        $clean = preg_replace('/\s+/', ' ', (string) $clean);
        $clean = mb_substr(trim($clean), 0, 50);
        return mb_strlen($clean) >= 2 ? $clean : null;
    }
}
