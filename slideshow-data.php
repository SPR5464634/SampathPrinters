<?php
// Read-only image discovery for the homepage background. PHP 8+ hosting.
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

function isSlideshowImage(string $path, string $extension): bool {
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
    $root = __DIR__ . '/assets/slideshow';
    $result = ['version' => 1, 'mode' => 'live', 'images' => []];
    if (is_dir($root) && !is_link($root) && !is_link(dirname($root))) {
        foreach (new DirectoryIterator($root) as $file) {
            $name = $file->getFilename();
            if ($file->isDot() || $name[0] === '.' || strpos($name, '\\') !== false || $file->isLink() || !$file->isFile()) continue;
            $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
            if (!in_array($extension, ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp', 'avif'], true) || !isSlideshowImage($file->getPathname(), $extension)) continue;
            try {
                $version = $file->getMTime() . '-' . $file->getSize();
            } catch (Throwable $error) {
                continue; // An upload or deletion may still be in progress.
            }
            $result['images'][] = [
                'src' => 'assets/slideshow/' . rawurlencode($name) . '?v=' . $version,
                'filename' => $name,
            ];
        }
    }
    usort($result['images'], static fn(array $a, array $b): int => strnatcasecmp($a['filename'], $b['filename']) ?: strcmp($a['filename'], $b['filename']));
    $json = json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    if ($method !== 'HEAD') echo $json;
} catch (Throwable $error) {
    http_response_code(500);
    if ($method !== 'HEAD') echo json_encode(['error' => 'Slideshow temporarily unavailable']);
}
