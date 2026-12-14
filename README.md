# Плагин для ChatGPT: анимации и видео-файлы

Инструменты:
- `check_storyboard` проверяет раскадровку (длины текста, число персонажей, позы, сюжетная дуга).
- `make_video` рисует вертикальное MP4 (9:16, плоский мультяшный стиль) и отдаёт ссылку на файл.
- `render_animation` показывает SVG/HTML-анимацию прямо в чате.

Как «думает» ChatGPT: инструкции сервера (INSTRUCTIONS в server.mjs) велят идти по шагам:
мысль -> раскадровка -> check_storyboard -> исправления -> make_video. Плагин отказывается рендерить, пока есть ошибки.

## Файлы в репозитории (все в корне)
server.mjs, video.mjs, storyboard.mjs, renderer.cjs, package.json, DejaVuSans-Bold.ttf, README.md

## Запуск
Render: Build `npm install`, Start `npm start`. Адрес берётся из RENDER_EXTERNAL_URL (или задай PUBLIC_URL).
Подключение: ChatGPT -> Плагины -> Добавить -> пользовательский сервер MCP -> https://<адрес>/mcp

## Заметки
- Готовое видео живёт 1 час, потом удаляется.
- Без звука.
- Рендер идёт по одному видео за раз.
