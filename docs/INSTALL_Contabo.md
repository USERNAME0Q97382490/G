<!-- © 2026 David Sichynava Все права защищены. -->
# Установка «4meter» на сервер Contabo

Результат: сайт `https://ваш-домен`, вход по логину и паролю, два постоянных пользователя —
**Admin** (администратор) и **User** (пользователь). Приложение, проекты и журнал входов хранятся на сервере.

Сервер написан на Node.js **без сторонних пакетов** (`npm install` не нужен): база — встроенный SQLite,
пароли — scrypt, HTTPS — Caddy с бесплатным сертификатом Let's Encrypt.

---

## 0. Что понадобится

* VPS Contabo с **Ubuntu 24.04** (подойдёт самый младший тариф), доступ `root` по SSH.
* **Домен** (или поддомен), например `plan.vashdomen.ru`. Без домена нельзя получить нормальный HTTPS —
  вариант без домена для личной работы в разделе 13.
* Архив `4meter-server-v12.2.zip` (из этого комплекта).

Во всех командах ниже замените `plan.example.com` на свой домен, а `IP_СЕРВЕРА` — на IP из панели Contabo.

## 1. Домен → сервер

В панели регистратора домена создайте **A-запись**: `plan` (или `@`) → `IP_СЕРВЕРА`.
Проверить (через 5–30 минут): `ping plan.example.com` должен показывать IP сервера.

## 2. Подготовка сервера

Подключитесь с Windows (PowerShell): `ssh root@IP_СЕРВЕРА`

```bash
apt update && apt -y full-upgrade
apt -y install unzip ufw unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades        # автоматические обновления безопасности — ответьте «Yes»

# брандмауэр: снаружи открыты только SSH и веб
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
```

Рекомендуется вход по SSH-ключу вместо пароля: на Windows `ssh-keygen`, затем
`type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@IP_СЕРВЕРА "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"`.
Убедившись, что вход по ключу работает, в `/etc/ssh/sshd_config` поставьте `PasswordAuthentication no`
и выполните `systemctl restart ssh`.

## 3. Node.js 24 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
bash /tmp/nodesource_setup.sh
apt -y install nodejs
node -v          # должно быть v24.x (минимум v22.13)
```

## 4. Загрузка программы

С компьютера (PowerShell, в папке с архивом):

```powershell
scp 4meter-server-v12.2.zip root@IP_СЕРВЕРА:/root/
```

На сервере:

```bash
useradd --system --home /var/lib/4meter --shell /usr/sbin/nologin fourmeter
mkdir -p /opt/4meter /var/lib/4meter
unzip -o /root/4meter-server-v12.2.zip -d /opt/4meter
chown -R root:root /opt/4meter && chmod -R a+rX,go-w /opt/4meter      # код — только чтение
chown fourmeter:fourmeter /var/lib/4meter && chmod 700 /var/lib/4meter        # база — только для fourmeter
```

## 5. Настройки

```bash
cp /opt/4meter/deploy/4meter.env.example /etc/4meter.env
nano /etc/4meter.env               # PUBLIC_ORIGIN=https://plan.example.com  ← свой домен
chown root:fourmeter /etc/4meter.env && chmod 640 /etc/4meter.env
```

## 6. Пользователи Admin и User (постоянные пароли)

Сначала установите команду управления `4meter` (обёртка над `server/cli.mjs`):

```bash
install -m 755 /opt/4meter/deploy/4meter /usr/local/bin/4meter
```

**Вариант А — сервер сам придумает стойкие пароли** (20 символов) и покажет их один раз:

```bash
4meter init
```

Сохраните оба пароля в менеджер паролей — повторно они не выводятся.

**Вариант Б — свои пароли** (не короче 10 символов; ввод скрыт, спросит два раза):

```bash
4meter init                 # создаст Admin и User
4meter passwd Admin         # задать свой пароль Admin
4meter passwd User          # задать свой пароль User
```

Пароли постоянные — срока действия нет. Сменить: в приложении кнопкой «Пароль»
или на сервере `4meter passwd <логин>`. При смене пароля все сессии этого пользователя на других устройствах завершаются.

## 7. Запуск как службы

```bash
cp /opt/4meter/deploy/4meter.service /opt/4meter/deploy/4meter-backup.service /opt/4meter/deploy/4meter-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now 4meter 4meter-backup.timer
systemctl status 4meter --no-pager          # active (running)
curl -sI http://127.0.0.1:8080/login | head -1     # HTTP/1.1 200 OK
```

Служба работает под пользователем `fourmeter` в «песочнице» systemd: код только для чтения,
писать можно только в `/var/lib/4meter`, наружу порт 8080 не открыт.

## 8. HTTPS (Caddy)

```bash
apt -y install debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
apt update && apt -y install caddy

cp /opt/4meter/deploy/Caddyfile /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile          # plan.example.com → свой домен
mkdir -p /var/log/caddy && chown caddy:caddy /var/log/caddy
systemctl reload caddy
```

Caddy сам получит и будет продлевать сертификат. Откройте `https://plan.example.com` — появится страница входа.

## 9. Проверка

* `https://plan.example.com` → страница входа «4meter».
* Неверный пароль → «Неверный логин или пароль». После 5 ошибок логин блокируется на 1, 2, 4 … 60 минут;
  после 10 ошибок с одного адреса — блокируется адрес на 15 минут.
* Вход `Admin` → приложение; справа вверху имя, кнопки «⬆ На сервер», «⬇ С сервера», «Журнал», «Пароль», «Выход».
* Журнал входов: кнопка «Журнал» (только Admin) или `4meter log 50`.

## 10. Резервные копии

Копия базы делается каждый день в 03:30 в `/var/lib/4meter/backup/` (хранятся 30 последних).
Вручную: `4meter backup /var/lib/4meter/backup/manual.db`.
Скопировать к себе на компьютер: `scp root@IP_СЕРВЕРА:/var/lib/4meter/backup/*.db .`

Восстановление: `systemctl stop 4meter`, скопировать нужный файл в `/var/lib/4meter/4meter.db`
(`chown fourmeter:fourmeter`, `chmod 600`), удалить `4meter.db-wal` и `4meter.db-shm`, `systemctl start 4meter`.

## 11. Обновление программы

```bash
scp 4meter-server-v12.X.zip root@IP_СЕРВЕРА:/root/          # с компьютера
unzip -o /root/4meter-server-v12.X.zip -d /opt/4meter          # на сервере; база и пароли не затрагиваются
chown -R root:root /opt/4meter && chmod -R a+rX,go-w /opt/4meter
systemctl restart 4meter
```

## 12. Команды управления

| Команда | Что делает |
|---|---|
| `4meter users` | список пользователей, последний вход |
| `4meter passwd User` | новый пароль (ввод скрыт); `--generate` — сгенерировать |
| `4meter add Ivan user Иван Петров` | ещё один пользователь (роль `admin` или `user`) |
| `4meter disable User` / `4meter enable User` | отключить / включить вход (сессии завершаются сразу) |
| `4meter logout all` | завершить все сессии |
| `4meter unlock` | снять блокировки после неудачных входов |
| `4meter log 100` | журнал входов |
| `journalctl -u 4meter -f` | журнал сервера |

## 13. Без домена (только для себя)

Порт 8080 не открыт наружу, но можно зайти через зашифрованный SSH-туннель:

```powershell
ssh -L 8080:127.0.0.1:8080 root@IP_СЕРВЕРА
```

Пока окно открыто, в браузере на своём компьютере: `http://localhost:8080`.
Открывать сайт по голому `http://IP` наружу не надо — пароль пошёл бы по сети открытым текстом.

## 14. Что сделано для безопасности

* **Пароли**: scrypt (N=2¹⁷, r=8, p=1, соль 16 байт) — рекомендация OWASP; сравнение за постоянное время.
  Открытый пароль нигде не хранится и не пишется в журнал.
* **Перебор**: блокировка логина (5 ошибок, 1→60 мин) и адреса (10 ошибок за 15 мин); счётчики в базе —
  переживают перезапуск. Ответ одинаковый и по времени, и по тексту — по нему не узнать, есть ли такой логин.
* **Сессии**: случайный токен 256 бит в cookie `__Host-sid` (HttpOnly, Secure, SameSite=Strict); в базе — только его SHA-256.
  Новый токен при каждом входе; выход по времени и по бездействию; смена пароля завершает сессии на других устройствах.
* **CSRF**: SameSite=Strict + проверка Origin + токен в заголовке для любых изменяющих запросов; вход принимается только как JSON.
* **SQL-инъекции**: только подготовленные запросы с параметрами.
* **Права**: User видит и меняет только свои проекты; Admin — все проекты и журнал входов.
* **Заголовки**: CSP без внешних источников, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy no-referrer.
* **Сеть и система**: наружу только 22/80/443; Node слушает 127.0.0.1; служба изолирована systemd; база с правами 600.
* **Ограничения**: размер запроса входа 4 КБ, проекта 64 МБ; 600 запросов в минуту с адреса; таймауты соединений.

## 15. Неполадки

| Признак | Что проверить |
|---|---|
| Сайт не открывается | `systemctl status caddy 4meter`, `ufw status`, A-запись домена |
| Caddy не получил сертификат | домен указывает на IP сервера, порты 80/443 открыты: `journalctl -u caddy -n 50` |
| После входа снова страница входа | открыт ли сайт по `https://`; совпадает ли `PUBLIC_ORIGIN` с адресом |
| «Слишком много попыток» | подождать или `4meter unlock` |
| `node: bad option` / нет `node:sqlite` | `node -v` должна быть ≥ 22.13 (раздел 3) |

## 16. Переход с версий 11.x («Обмерочный план», служба `obmer`)

В версии 12.0 программа называется **4meter**, а служебные имена изменены: служба `4meter`, пользователь `fourmeter`,
каталоги `/opt/4meter`, `/var/lib/4meter`, настройки `/etc/4meter.env`, команда `4meter`.
Сервер сам продолжит работать со старой базой `obmer.db`, но проще перенести всё один раз:

```bash
systemctl stop obmer obmer-backup.timer && systemctl disable obmer obmer-backup.timer
useradd --system --home /var/lib/4meter --shell /usr/sbin/nologin fourmeter
mv /var/lib/obmer /var/lib/4meter && mv /var/lib/4meter/obmer.db /var/lib/4meter/4meter.db
rm -f /var/lib/4meter/obmer.db-wal /var/lib/4meter/obmer.db-shm           # база была остановлена штатно
chown -R fourmeter:fourmeter /var/lib/4meter && chmod 700 /var/lib/4meter
mv /etc/obmer.env /etc/4meter.env && sed -i 's#/var/lib/obmer#/var/lib/4meter#' /etc/4meter.env
chown root:fourmeter /etc/4meter.env && chmod 640 /etc/4meter.env
mkdir -p /opt/4meter && unzip -o /root/4meter-server-v12.2.zip -d /opt/4meter
chown -R root:root /opt/4meter && chmod -R a+rX,go-w /opt/4meter
install -m 755 /opt/4meter/deploy/4meter /usr/local/bin/4meter
rm -f /usr/local/bin/obmer /etc/systemd/system/obmer.service /etc/systemd/system/obmer-backup.*
cp /opt/4meter/deploy/4meter.service /opt/4meter/deploy/4meter-backup.service /opt/4meter/deploy/4meter-backup.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now 4meter 4meter-backup.timer
```

Пользователи и пароли сохраняются. Проверьте `systemctl status 4meter` и вход на сайте; затем `/opt/obmer` можно удалить.

