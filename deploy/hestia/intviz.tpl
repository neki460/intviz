# Шаблон Hestia для HTTP. Устанавливается в /usr/local/hestia/data/templates/web/nginx/php-fpm/.
server {
	listen      %ip%:%web_port%;
	server_name %domain_idn% %alias_idn%;
	access_log  /var/log/nginx/domains/%domain%.log combined;
	access_log  /var/log/nginx/domains/%domain%.bytes bytes;
	error_log   /var/log/nginx/domains/%domain%.error.log error;

	include %home%/%user%/conf/web/%domain%/nginx.forcessl.conf*;

	server_tokens off;

	proxy_set_header Host $host;
	proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
	proxy_set_header X-Forwarded-Proto $scheme;

	location / {
		proxy_pass http://127.0.0.1:8081;
	}

	include %home%/%user%/conf/web/%domain%/nginx.conf_*;
}
