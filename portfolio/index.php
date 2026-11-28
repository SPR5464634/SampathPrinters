<?php
// Gallery entry point for PHP hosting, including hosts without URL rewriting.
declare(strict_types=1);
$script = $_SERVER['SCRIPT_NAME'] ?? '/portfolio/index.php';
$siteRoot = rtrim(str_replace('\\', '/', dirname(dirname($script))), '/') . '/';
if ($siteRoot === './') $siteRoot = '/';
$page = file_get_contents(dirname(__DIR__) . '/portfolio.html');
if ($page === false) {
    http_response_code(404);
    exit('Portfolio page unavailable');
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
$base = '<base href="' . htmlspecialchars($siteRoot, ENT_QUOTES, 'UTF-8') . '">';
echo str_replace('<head>', "<head>\n  " . $base, $page);
