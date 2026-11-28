<?php
// Automatic read-only folder index for PHP 8+ hosting.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}
function friendlyName(string $name): string {
    return ucfirst(trim(preg_replace('/\s+/', ' ', str_replace(['_', '-'], ' ', $name)) ?? $name));
}
function isPortfolioImage(string $path, string $extension): bool {
    $handle = @fopen($path, 'rb');
    if ($handle === false) return false;
    $head = fread($handle, 64);
    fclose($handle);
    if (!is_string($head)) return false;
    switch ($extension) {
        case 'jpg': case 'jpeg': case 'jfif': return strncmp($head, "\xFF\xD8\xFF", 3) === 0;
        case 'png': return strncmp($head, "\x89PNG\r\n\x1A\n", 8) === 0;
        case 'gif': return in_array(substr($head, 0, 6), ['GIF87a', 'GIF89a'], true);
        case 'webp': return substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP';
        case 'avif': return substr($head, 4, 4) === 'ftyp' && (strpos(substr($head, 8), 'avif') !== false || strpos(substr($head, 8), 'avis') !== false);
        default: return false;
    }
}
try {
    $root = __DIR__ . '/assets/portfolio';
    $details = [];
    $detailsFile = __DIR__ . '/portfolio-details.json';
    if (is_file($detailsFile) && !is_link($detailsFile)) {
        $decoded = json_decode(file_get_contents($detailsFile), true);
        if (is_array($decoded)) $details = $decoded;
    }
    $result = ['version' => 2, 'mode' => 'live', 'routes' => 'php', 'categories' => []];
    if (is_dir($root) && !is_link($root) && !is_link(dirname($root))) {
        foreach (new DirectoryIterator($root) as $folder) {
            $id = $folder->getFilename();
            if ($folder->isDot() || $id[0] === '.' || strpos($id, '\\') !== false || $folder->isLink() || !$folder->isDir()) continue;
            $images = [];
            foreach (new DirectoryIterator($folder->getPathname()) as $file) {
                $name = $file->getFilename();
                if ($file->isDot() || $name[0] === '.' || $file->isLink() || !$file->isFile()) continue;
                $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
                if (!in_array($extension, ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp', 'avif'], true) || !isPortfolioImage($file->getPathname(), $extension)) continue;
                $modified = $file->getMTime();
                $entry = $details[$id . '/' . $name] ?? [];
                $title = is_array($entry) ? ($entry['title'] ?? null) : null;
                $images[] = [
                    'src' => 'assets/portfolio/' . rawurlencode($id) . '/' . rawurlencode($name) . '?v=' . $modified . '-' . $file->getSize(),
                    'title' => is_string($title) && trim($title) !== '' ? trim($title) : friendlyName(pathinfo($name, PATHINFO_FILENAME)),
                    'filename' => $name,
                    'modified' => $modified,
                ];
            }
            usort($images, static fn(array $a, array $b): int => ($b['modified'] <=> $a['modified']) ?: strcasecmp($a['filename'], $b['filename']));
            $result['categories'][] = ['id' => $id, 'title' => friendlyName($id), 'images' => $images];
        }
    }
    usort($result['categories'], static fn(array $a, array $b): int => strcasecmp($a['id'], $b['id']));
    $json = json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    if ($method !== 'HEAD') echo $json;
} catch (Throwable $error) {
    http_response_code(500);
    if ($method !== 'HEAD') echo json_encode(['error' => 'Portfolio temporarily unavailable']);
}
