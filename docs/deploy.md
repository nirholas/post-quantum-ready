# Deploying postquantumready.dev

The site is one Cloudflare Worker (`worker/`) with the app running as a
[Cloudflare Container](https://developers.cloudflare.com/containers/) behind it:

```
browser ──▶ Worker (worker/src/index.js) ──▶ Scanner Durable Object (worker/src/scanner.js)
                                               └──▶ container: the repo's Dockerfile, Next.js on :8080
```

- The Worker handles the www and workers.dev redirects, adds `X-Client-IP` and the shared secret
  (`X-Origin-Auth`), and forwards everything else to the `scanner` instance of the `SCANNER`
  Durable Object.
- The Durable Object starts the container on the first request (`enableInternet: true`: the
  scanner opens raw TLS connections to any host on port 443), waits until
  `/api/v1/research` answers, and keeps it running for 15 minutes after the last request.
- The image is built from `../Dockerfile` (`worker/wrangler.toml`, Durable Object scheduling
  policy); `scanner.js` starts it as instance type `basic` (1/4 vCPU, 1 GiB, 4 GB disk).

Why a container: Workers can open TCP sockets, but not to Cloudflare IP ranges, so a Worker-only
scanner could not grade any site behind Cloudflare.

## Requirements

- The Cloudflare account that holds the `postquantumready.dev` zone, on the **Workers Paid** plan
  (Containers are not available on Free).
- An API token for that account with Workers Scripts, Workers Routes and Containers edit.
- Docker running locally: `wrangler deploy` builds the image (linux/amd64) and pushes it to
  Cloudflare's registry.

## Deploy

```sh
cd worker
# Once, or to rotate: the Worker hands this to the container at start.
openssl rand -hex 32 | npx wrangler secret put ORIGIN_SHARED_SECRET
npx wrangler deploy
```

The first deploy takes a few minutes while the container provisions; requests answer 5xx until
then. Check it:

```sh
curl -s https://postquantumready.dev/api/v1/research | head -c 200
curl -s "https://postquantumready.dev/api/v1/check?domain=cloudflare.com" | head -c 300   # a Cloudflare-hosted target
curl -s "https://postquantumready.dev/api/v1/check?domain=github.com" | head -c 300
```

Container status, logs and metrics: dashboard → Workers & Pages → Containers.

Rotating the secret: run the `secret put` line again. A running container keeps the old value until
it restarts, so restart it from the dashboard (or redeploy) right after.

## Running on another host

Remove the `[[containers]]`, `[[durable_objects.bindings]]` and `[exports.Scanner]` blocks from
`worker/wrangler.toml` and set `ORIGIN_URL` to any HTTPS origin running the Docker image (with the
same `ORIGIN_SHARED_SECRET` in its environment). The Worker then forwards there instead.

```sh
docker build -t post-quantum-ready . && docker run -e ORIGIN_SHARED_SECRET=... -p 8080:8080 post-quantum-ready
```

## Cost

Workers Paid is $5 a month and includes 25 GiB-hours of container memory, 375 vCPU-minutes and
200 GB-hours of disk (Cloudflare's pricing page, December 2026). The container sleeps 15 minutes
after the last request, so idle time is not billed as running time.
