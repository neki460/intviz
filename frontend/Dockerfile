# Клиент — статические HTML, CSS и JS без сборки; Nginx отдаёт их и проксирует /api на сервер.
FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/public/ /usr/share/nginx/html/
EXPOSE 80
