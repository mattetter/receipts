# Deploying Receipts to the VPS

The app runs in Docker on the VPS next to the other services, listening on `127.0.0.1:8087`.
Caddy (installed directly on the host) terminates HTTPS and forwards to it. Postgres runs in its
own container with no public port.

```
internet → Caddy (443) → 127.0.0.1:8087 → app container → db container (private network)
```

## One-time setup

**1. DNS.** Point `receipts.mattetter.com` at the VPS (an A record to the same IP as the other
subdomains). Skip if you have a wildcard `*.mattetter.com` record. Check with:

```sh
dig +short receipts.mattetter.com     # should print the VPS IP
```

**2. Get the code onto the VPS.**

```sh
ssh matt@mattetter.com
git clone https://github.com/<you>/receipts.git ~/receipts    # public repo
cd ~/receipts
```

For a private repo, add a deploy key first: `ssh-keygen -t ed25519 -f ~/.ssh/receipts_deploy -N ""`,
add the `.pub` file in GitHub under the repo's Settings > Deploy keys (read-only), then clone with
`git clone git@github.com:<you>/receipts.git ~/receipts`.

**3. Secrets.**

```sh
cp deploy/.env.example deploy/.env
sed -i "s/change-me/$(openssl rand -hex 24)/" deploy/.env
chmod 600 deploy/.env
```

**4. Start it.**

```sh
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build
curl -s localhost:8087 | grep -o 'Database [a-z]*'    # should print "Database connected"
```

**5. Caddy.** Append `deploy/Caddyfile.snippet` to `/etc/caddy/Caddyfile`, then:

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy gets the HTTPS certificate automatically on the first request. Visit
https://receipts.mattetter.com.

**6. Nightly backups.**

```sh
chmod +x ~/receipts/deploy/backup.sh
crontab -e
# add this line (runs at 3:17 am server time):
17 3 * * * /home/matt/receipts/deploy/backup.sh >> /home/matt/backups/receipts.log 2>&1
```

Test it once by hand (`~/receipts/deploy/backup.sh && ls ~/backups/receipts`), then test a
restore into a scratch database:

```sh
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T db createdb -U receipts restore_test
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T db pg_restore -U receipts -d restore_test < ~/backups/receipts/receipts-$(date +%F).dump
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T db dropdb -U receipts restore_test
```

These backups live on the same server. Copying them off-server (for example to a Hetzner
Storage Box) is still to do.

## Email

The site sends two kinds of email: confirm-your-address links and password-reset links. It sends
them through [Resend](https://resend.com). Without a key, emails are only printed to the app's log
and nobody receives them, so set this up before inviting anyone.

1. Create a Resend account and add the domain the mail comes from (e.g. `receipts.mattetter.com`).
2. Resend shows a few DNS records (SPF and DKIM, as TXT records). Add them wherever mattetter.com's
   DNS is managed, then press Verify in Resend. This is what keeps the mail out of spam folders.
3. Create an API key with "Sending access" only.
4. Put it in `deploy/.env` as `RESEND_API_KEY=...`, and set `EMAIL_FROM` to an address on the
   verified domain. Redeploy.
5. Test it: sign up with your own address and check the confirm link arrives.

## Every deploy after that

From the laptop, after pushing to `main`:

```sh
./deploy/deploy.sh
```

## Useful commands on the VPS

```sh
cd ~/receipts
docker compose -f deploy/compose.yaml logs -f app     # app logs
docker compose -f deploy/compose.yaml ps              # status
docker compose -f deploy/compose.yaml exec db psql -U receipts   # database shell
```
