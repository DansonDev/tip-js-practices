# Эксплуатация релиза 1.0.0

## Запуск и остановка

Выполнять команды из `practice-14` с настроенным локальным `.env`.

```bash
docker compose config --quiet
docker compose up --build -d
docker compose ps
curl -fsS http://127.0.0.1:5505/health/live
curl -fsS http://127.0.0.1:5505/health/ready
npm run smoke
docker compose down
```

Перед остановкой завершить новые действия клиентов. Compose отправляет SIGTERM, после чего API закрывает HTTP-сервер и пул. Named volume сохраняется. В локальном режиме остановить процесс API с `Ctrl+C`.

## Диагностика

| Симптом                 | Проверка                                                             | Действие                                                                    |
| ----------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Live 200, ready 503     | `docker compose ps db`, `docker compose logs --tail=30 db`           | Запустить БД, проверить учётные данные локально, снова запросить readiness. |
| API недоступен          | `docker compose ps api`, `docker compose logs --tail=30 api`         | Исправить конфигурацию, затем запустить `docker compose up -d api`.         |
| Порт занят              | `lsof -nP -iTCP:5505 -sTCP:LISTEN`                                   | Выбрать свободный внешний `API_PORT`, обновить `SMOKE_BASE_URL`.            |
| Частые `slow_request`   | `docker compose logs --tail=100 api`, сопоставление по request id    | Сверить порог и длительности, проверить соединения и запросы к БД.          |
| Debug reset отклоняется | Событие `startup_failed`, значения `NODE_ENV` и `ENABLE_DEBUG_RESET` | Использовать `ENABLE_DEBUG_RESET=false` в production.                       |

## Резервирование и восстановление

Снять дамп выделенной учебной базы и проверить его содержимое командой `pg_restore --list`. Выполнять из Compose-проекта, файл хранить вне Git. Имя и роль берутся из среды контейнера.

```bash
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > tip-tasks.dump
pg_restore --list tip-tasks.dump
```

Восстанавливать в заранее созданную **пустую отдельную** учебную базу `tip_tasks_restore` и проверить число записей. У роли должна быть возможность создать объекты в этой базе.

```bash
docker compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d tip_tasks_restore' < tip-tasks.dump
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d tip_tasks_restore -c "SELECT count(*) FROM public.tasks"'
```

Проверить восстановленные данные до переключения приложения. При локальном запуске использовать `pg_dump` и `pg_restore` с параметрами выделенного экземпляра. Дампы и конфигурацию с паролями в репозиторий не добавлять.

## Ограничения

Сервис предназначен для локальной учебной демонстрации. Резервирование ручное, проверки производительности и ротация журналов зависят от окружения. `docker compose down -v` уничтожает учебный volume и допустим только после отдельной проверки проекта и пригодности резервной копии.
