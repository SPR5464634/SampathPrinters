#!/usr/bin/env python3
"""Automatic portfolio and slideshow folders. Python 3.9+, no additional packages.

Run once and keep open while working. The browser checks for changes every
four seconds. This development server listens only on your own computer.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.jfif', '.png', '.gif', '.webp', '.avif'}
PUBLIC_EXTENSIONS = IMAGE_EXTENSIONS | {'.html', '.htm', '.css', '.js', '.json', '.ico', '.svg', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.pdf', '.mp4', '.webm', '.mp3', '.wav'}


def friendly_name(value: str) -> str:
    value = re.sub(r'\s+', ' ', value.replace('_', ' ').replace('-', ' ')).strip()
    return value[:1].upper() + value[1:]


def is_image(path: Path) -> bool:
    try:
        with path.open('rb') as stream:
            head = stream.read(64)
    except OSError:
        return False
    extension = path.suffix.lower()
    if extension in {'.jpg', '.jpeg', '.jfif'}:
        return head.startswith(b'\xff\xd8\xff')
    if extension == '.png':
        return head.startswith(b'\x89PNG\r\n\x1a\n')
    if extension == '.gif':
        return head[:6] in {b'GIF87a', b'GIF89a'}
    if extension == '.webp':
        return head[:4] == b'RIFF' and head[8:12] == b'WEBP'
    if extension == '.avif':
        return head[4:8] == b'ftyp' and (b'avif' in head[8:] or b'avis' in head[8:])
    return False


def scan_portfolio(root: Path = ROOT, mode: str = 'live', routes: str = 'path') -> dict:
    base = root / 'assets' / 'portfolio'
    result = {'version': 2, 'mode': mode, 'routes': routes, 'categories': []}
    try:
        details = json.loads((root / 'portfolio-details.json').read_text(encoding='utf-8'))
        if not isinstance(details, dict): details = {}
    except (OSError, ValueError):
        details = {}
    if not base.is_dir() or base.is_symlink() or base.parent.is_symlink():
        return result
    for folder in sorted(base.iterdir(), key=lambda item: item.name.casefold()):
        if (folder.name.startswith('.') or '\\' in folder.name or folder.is_symlink() or not folder.is_dir()):
            continue
        images = []
        try:
            candidates = list(folder.iterdir())
        except FileNotFoundError:
            continue
        for image in candidates:
            if (image.name.startswith('.') or image.is_symlink() or not image.is_file()
                    or image.suffix.lower() not in IMAGE_EXTENSIONS or not is_image(image)):
                continue
            try:
                stat = image.stat()
            except OSError:
                continue
            entry = details.get(f'{folder.name}/{image.name}', {})
            title = entry.get('title') if isinstance(entry, dict) else None
            images.append({
                'src': f'assets/portfolio/{quote(folder.name, safe="")}/{quote(image.name, safe="")}?v={stat.st_mtime_ns}-{stat.st_size}',
                'title': title.strip() if isinstance(title, str) and title.strip() else friendly_name(image.stem) or friendly_name(folder.name),
                'filename': image.name,
                'modified': stat.st_mtime_ns,
            })
        images.sort(key=lambda image: (-image['modified'], image['filename'].casefold()))
        result['categories'].append({'id': folder.name, 'title': friendly_name(folder.name), 'images': images})
    return result


def scan_slideshow(root: Path = ROOT, mode: str = 'live') -> dict:
    base = root / 'assets' / 'slideshow'
    result = {'version': 1, 'mode': mode, 'images': []}
    if not base.is_dir() or base.is_symlink() or base.parent.is_symlink():
        return result
    try:
        candidates = list(base.iterdir())
    except FileNotFoundError:
        return result
    for image in candidates:
        if (image.name.startswith('.') or '\\' in image.name or image.is_symlink()
                or not image.is_file() or image.suffix.lower() not in IMAGE_EXTENSIONS
                or not is_image(image)):
            continue
        try:
            stat = image.stat()
        except OSError:
            continue
        result['images'].append({
            'src': f'assets/slideshow/{quote(image.name, safe="")}?v={stat.st_mtime_ns}-{stat.st_size}',
            'filename': image.name,
        })
    def natural_key(image):
        parts = re.split(r'(\d+)', image['filename'].casefold())
        return tuple((1, int(part)) if part.isdigit() else (0, part) for part in parts), image['filename']
    result['images'].sort(key=natural_key)
    return result


def write_slideshow_indexes(root: Path = ROOT) -> dict:
    data = scan_slideshow(root, mode='snapshot')
    (root / 'slideshow-index.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (root / 'slideshow-index.js').write_text(
        '// Generated fallback. Use PHP hosting or START-WEBSITE.bat for automatic folder updates.\n'
        + 'window.SAMPATH_SLIDESHOW_INDEX = ' + json.dumps(data, ensure_ascii=True, separators=(',', ':')) + ';\n', encoding='utf-8')
    return data


def write_indexes(root: Path = ROOT) -> dict:
    data = scan_portfolio(root, mode='snapshot', routes='query')
    (root / 'portfolio-index.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (root / 'portfolio-index.js').write_text(
        '// Generated snapshot. Use the running local server for automatic folder updates.\n'
        + 'window.SAMPATH_PORTFOLIO_INDEX = ' + json.dumps(data, ensure_ascii=True, separators=(',', ':')) + ';\n', encoding='utf-8')
    write_slideshow_indexes(root)
    return data


class PortfolioHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, directory=ROOT, **kwargs):
        self.site_root = Path(directory).resolve()
        super().__init__(*args, directory=str(self.site_root), **kwargs)

    def do_GET(self):
        if urlsplit(self.path).path == '/portfolio-data.php':
            self.send_portfolio(False)
        elif urlsplit(self.path).path == '/slideshow-data.php':
            self.send_slideshow(False)
        else:
            super().do_GET()

    def do_HEAD(self):
        if urlsplit(self.path).path == '/portfolio-data.php':
            self.send_portfolio(True)
        elif urlsplit(self.path).path == '/slideshow-data.php':
            self.send_slideshow(True)
        else:
            super().do_HEAD()

    def send_portfolio(self, head_only):
        self.send_image_index(scan_portfolio, 'Portfolio', head_only)

    def send_slideshow(self, head_only):
        self.send_image_index(scan_slideshow, 'Slideshow', head_only)

    def send_image_index(self, scanner, label, head_only):
        try:
            content = json.dumps(scanner(self.site_root), ensure_ascii=False).encode('utf-8')
            status = 200
        except OSError:
            content = json.dumps({'error': label + ' temporarily unavailable'}).encode('utf-8')
            status = 500
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store, max-age=0')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        if not head_only:
            self.wfile.write(content)

    def send_head(self):
        url_path = urlsplit(self.path).path
        if url_path == '/portfolio':
            self.send_response(301)
            self.send_header('Location', '/portfolio/')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        if url_path.startswith('/portfolio/'):
            category = unquote(url_path[len('/portfolio/'):]).rstrip('/')
            if '/' in category or '\\' in category or category.startswith('.') or '\x00' in category:
                self.send_error(404)
                return None
            try:
                page = (self.site_root / 'portfolio.html').read_text(encoding='utf-8')
            except OSError:
                self.send_error(404)
                return None
            content = page.replace('<head>', '<head>\n  <base href="/">', 1).encode('utf-8')
            from io import BytesIO
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return BytesIO(content)
        path = Path(self.translate_path(self.path))
        try:
            relative = path.resolve().relative_to(self.site_root)
        except (OSError, ValueError):
            self.send_error(404)
            return None
        if any(part.startswith('.') for part in relative.parts):
            self.send_error(404)
            return None
        if path.is_file() and path.suffix.lower() not in PUBLIC_EXTENSIONS:
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404, 'Directory listings are disabled')
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--no-browser', action='store_true')
    parser.add_argument('--build', action='store_true', help='Rebuild portfolio and slideshow snapshots for direct HTML opening or static hosting')
    args = parser.parse_args()
    if args.build:
        data = write_indexes()
        count = sum(len(category['images']) for category in data['categories'])
        print(f'Updated snapshot: {len(data["categories"])} folder(s), {count} design(s).')
        print(f'Slideshow: {len(scan_slideshow()["images"])} picture(s).')
        print('Open index.html to view it. Run START-WEBSITE.bat for fully automatic changes.')
        return 0
    if not 1 <= args.port <= 65535:
        parser.error('--port must be between 1 and 65535')
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(PortfolioHandler, directory=ROOT))
    except OSError as error:
        print(f'Could not start the portfolio server: {error}', file=sys.stderr)
        print('Try: python portfolio_server.py --port 8001', file=sys.stderr)
        return 1
    url = f'http://127.0.0.1:{args.port}/index.html'
    print(f'Sampath Printers is running at {url}')
    print('Create category folders inside assets/portfolio and add your images.')
    print('Drop background pictures into assets/slideshow; any image filename is fine.')
    print('The browser updates every four seconds. Keep this window open. Ctrl+C stops it.')
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nPortfolio server stopped.')
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
