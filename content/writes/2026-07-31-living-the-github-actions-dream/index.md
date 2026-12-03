+++
aliases = ["/writes/living-the-github-actions-dream/"]
path = "writes/2026-07-31-living-the-github-actions-dream"
title = "Living the GitHub Actions Dream"
date = 2026-07-31
draft = false
description = "Making Docker builds and GitHub Actions CI fast: BuildKit, layer caching, Arm runners, and why Rust builds hurt."

[taxonomies]
tags = ["ci", "github-actions", "docker", "devops"]
+++

Personally, for me its deeply frustrating when I watch a CI pipeline spin for 45 minutes when I know the actual work takes maybe 3 minutes. You push a one line fix, grab coffee, check Slack, and the build is still chugging away. The green checkmark feels less like validation and more like a hostage release tbh. I have mass cancelled CI runs more times than I can count during my internship, and every time I do it I wonder why we collectively decided this was acceptable.

I did lot of to-and-fro with CI during internships. This post is my attempt to document everything I have learned about making Docker builds fast, GitHub Actions efficient, and CI pipelines that dont make you wanna mass cancel runs. Along the way I will share the tricks that actually work and the ones that sound good but dont.

## What even is a Docker layer?

To get why Docker builds are slow, you first need to know what Docker is actually doing when it builds an image. An image isnt one big blob of data, its a stack of layers, and each layer is basically a set of filesystem changes. `FROM ubuntu:22.04` pulls down a base layer, `RUN apt-get update` puts a new layer on top with whatever that command changed, and every instruction in your Dockerfile creates a new layer.

The [OCI image specification](https://github.com/opencontainers/image-spec) defines how these layers work. Each layer is pretty much a tarball of filesystem changes with a content-addressable hash, so 2 layers with the same contents get the same hash, no matter when or where they were built. The image manifest ties all the layers together and points to a config file that says how to run the container.

Before building a layer, Docker checks if it already has one with the same hash, and thats the whole foundation of Docker caching. The problem is that layers form a chain, so if any layer changes, every layer after it has to be rebuilt. Thats why the order of instructions in your Dockerfile matters so much, and why putting `COPY . .` early is such a disaster for caching (been there, done that (ー_ー；)). Any file in your project changes, that layer changes, and a wave of invalidation runs all the way to the end of the chain. How far that wave travels decides how much of the build reruns on every single change.

<figure class="sd-viz" data-viz="layers"></figure>

The union filesystem Docker uses to stack these layers has its own quirks. Delete a file in a later layer and it isnt actually removed from the earlier one, Docker just adds a whiteout marker that hides it. So if you install something and delete it in a later layer, your image can be way bigger than you expect, because the bytes are still there, just hidden.

### Why BuildKit changed everything

For years Docker used what we now call the legacy builder. It went through your Dockerfile one instruction at a time, and even multi-stage builds ran one stage after another, whether or not they depended on each other. Obviously this is bad, like really bad for anything with more than 1 stage.

[BuildKit](https://github.com/moby/buildkit) changed this by treating the Dockerfile as a DAG instead of a straight line. A [solver](https://github.com/moby/buildkit/blob/master/docs/dev/solver.md) turns it into [LLB](https://docs.docker.com/build/buildkit/) (the Low Level Build format), a content-addressable graph of every operation, and a [scheduler](https://github.com/moby/buildkit/blob/master/docs/dev/solver.md#scheduler) keeps running any node whose dependencies are done. So if B and C are both waiting on A, they run together the moment A finishes.

<figure class="sd-viz" data-viz="buildkit"></figure>

Parallelism happens at threex levels, independent stages (your Node frontend builds while your Go backend compiles), independent instructions inside a stage, and deduplication across concurrent builds. That last one is the clever bit imo. Content addressable storage spots when builds would produce an identical layer, so 3 services running the same pnpm install on one runner compute it once, whether the builds come from different devs or a docker bake command.

BuildKit also brought a much more flexible caching model, with local directories, registry images, inline cache metadata and the GitHub Actions cache as backends you can stack as fallbacks. Cache mounts are the big one for builds that download dependencies. Instead of pulling your pnpm packages or pip deps fresh every time, you mount a persistent cache directory that survives between builds, like `RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt`, and since the directory isnt part of the final image it doesnt bloat it.

this one took me embarassingly long to get, and it explains a lot of the "we enabled caching and its still slow" complaints. Docker caching isnt one cache, its at least 3. The layer cache is the chain of instructions, and export backends like `type=gha` or `type=registry` save and restore it. Mount caches are directories that make a rerun cheap when the invalidation wave hits your install step, cuz the package manager finds its downloads and the compiler finds its incremental state. And the image store at `/var/lib/docker` holds pulled and built images. Mount caches arent part of any layer though, so they are never in the export bundle, and on a fresh runner the 1 step you needed to be fast runs from scratch.

<figure class="sd-viz" data-viz="caches"></figure>

In the Rust case above, a dependency change takes a few seconds on a persistent builder with warm mounts, but the GitHub Actions cache backend made it about 8x slower than having no cache at all (yes, slower than nothing xD). It paid to import and export layers that the change invalidated anyway, and the state that would have helped wasnt in the export.

On ephemeral runners the workaround is the [buildkit-cache-dance](https://github.com/reproducible-containers/buildkit-cache-dance) pattern. You store the contents of your cache mount directorys in the GitHub Actions cache, inject them into the builder before the build, and extract them after. its hacky but it works, not as fast as mounts that persist natively but much faster than starting from scratch every time.

{% raw %}
```yaml
- name: Cache
  uses: actions/cache@v4
  with:
    path: cache-mount
    key: cache-mount-${{ hashFiles('Dockerfile') }}

- name: Restore Docker cache mounts
  uses: reproducible-containers/buildkit-cache-dance@v3
  with:
    cache-map: |
      {
        "var-cache-apt": "/var/cache/apt",
        "var-lib-apt": "/var/lib/apt"
      }
```
{% endraw %}

Counterintuitively, sometimes the best fix for CI is to drop cache mounts entirely and rely on the layer cache. Cache mounts add non-determinism to layer identity because the mount state becomes part of the layer's hash, so on ephemeral runners where the mount is always empty, every layer with a cache mount misses and runs from scratch, even with a warm registry cache. Without the mount the layer is fully determined by its inputs, and if your lockfile hasnt changed BuildKit matches it from the registry and skips the step entirely. Cache mounts optimize for warm rebuilds but break cross-machine cache matching, and in CI you often want the opposite.

Monorepos hit another gotcha. A cache mount is shared by every build on the same host, which is fine for npm or pnpm since they were designed for lock free concurrent access, but apt takes a pessimistic file lock, so when 2 apt commands fight over the same cache the loser just fails. `sharing=locked` gives exclusive access at the cost of serializing builds that share the mount, and with 5 apps all locking the same sccache mount, a cross cutting commit turns into a queue where only 1 app compiles at a time. Give each app its own mount with the `id` field.

```dockerfile
RUN --mount=type=cache,target=/sccache,sharing=locked,id=myapp \
    cargo build --release
```

BuildKit also added secret mounts. Instead of copying your SSH key or API token into the image and deleting it later (which leaves it sitting in an earlier layer lol), you mount it for a single RUN instruction and it never ends up in any layer.

Since Docker 23.0 `docker build` is an alias for `docker buildx build`, so you are already on BuildKit, and buildx adds builder management, imagetools for multi-platform manifests, and Bake for building several images from one config. Of its 4 builder types (docker, docker-container, remote, kubernetes), the default docker one is pretty limited, and docker-container is the one you want for registry or remote cache backends. `docker/build-push-action` uses BuildKit by default btw, so thats one less thing to worry about.

```bash
docker buildx create --name mybuilder --driver docker-container
docker buildx use mybuilder
```

### Writing Dockerfiles that do not hate you

The biggest single win for Docker build speed is ordering your Dockerfile instructions right, stuff that rarely changes at the top and stuff that changes all the time at the bottom. Start with the base image and system deps, then copy only your dependency manifests like package.json, requirements.txt, Cargo.toml or go.mod and install from them, and only then copy your app code and build it. Now the dependency layer only rebuilds when your dependencies change, and the payoff is basically the cost of the step it protects. A cheap pnpm install saves a little, while Python with native wheels like numpy and scipy rebuilds about 24x faster on every source change.

```dockerfile
FROM node:20-slim
WORKDIR /app

# System deps (rarely change)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Dependency manifest (changes when deps change)
COPY package.json package-lock.json ./
RUN pnpm install --frozen-lockfile --prod

# Application code (changes frequently)
COPY . .
RUN pnpm run build
```

the .dockerignore file is criminally underused tbh. Without it `COPY . .` copies everything in your build context, node_modules, .git, build artifacts and whatever else is lying around. The COPY layer gets huge and slow, and your cache gets invalidated by files that have nothing to do with the build, like you edit your README and the whole app rebuilds. Exclude anything the Dockerfile recreates, like node_modules and dist, plus anything the runtime never needs, and a COPY layer of 100MB+ can drop to almost nothing.

```text
node_modules
dist
.git
.github
.gitignore
Dockerfile*
README.md
.editorconfig
*.log
.env*
```

Multi-stage builds keep the final image small. You build in one stage with all the tools, then copy only the built artifacts into a minimal runtime stage, cuz your final image doesnt need gcc, make or your entire node_modules. The Rust builder stage can be gigabytes while the final stage is just your binary on a slim Debian base, and the smaller attack surface is a nice security win too.

```dockerfile
FROM rust:1.75 as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /app/target/release/myapp /usr/local/bin/
CMD ["myapp"]
```

For compiled languages like Go or Rust, bind mounts go 1 step further. Instead of a COPY and then a RUN, you mount the source straight into the RUN instruction, so its there during compilation but never becomes a layer.

```dockerfile
RUN --mount=type=bind,target=. go build -o /app
```

For a regular RUN the builder only checks whether the instruction string changed, but for a RUN with a bind mount it checksums the metadata of the mounted files, same as it does for COPY and ADD, so bind mounts invalidate predictably when your sources change.

`COPY --link` was supposed to stop cascading invalidation by building the copied files as an independent layer on scratch and merging them in with a MergeOp, and Netflix reported builds going from over an hour to 3 minutes with it. In practice it often makes builds slower, because 1 build becomes 2 graphs that have to be merged, and BuildKit's garbage collector has had bugs that treat linked layers as 0 bytes. Teams that have run millions of builds basically say avoid it, unless you are rebasing images onto updated bases and have benchmarked it against a plain COPY.

When your images get big and you dont know why, [dive](https://github.com/wagoodman/dive) shows each layer with the files added, removed or modified, so mistakes like copying node_modules before installing are easy to spot. Its CI mode (`CI=true`) fails the build when efficiency or wasted bytes cross thresholds in a `.dive-ci` file (start lenient, tighten over time). [Hadolint](https://github.com/hadolint/hadolint) lints Dockerfiles, and [Grype](https://github.com/anchore/grype) scans images for vulnerabilities and can fail the build on High or Critical findings.

A super common mistake is not clearing the apt cache after installing packages. The downloaded tarballs and package lists arent needed at runtime, and cleaning them up in a seperate RUN does nothing, because layers are immutable and the bytes stay in the earlier layer behind a whiteout. The old school fix is to update, install and clean up in a single RUN. With BuildKit the better move is to mount the apt cache, so it persists across builds but never enters the image, and you get small images and fast rebuilds at the same time.

```dockerfile
RUN rm -f /etc/apt/apt.conf.d/docker-clean && \
    echo 'Binary::apt::APT::Keep-Downloaded-Packages "true";' > /etc/apt/apt.conf.d/keep-cache

RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && \
    apt-get install -y --no-install-recommends build-essential
```

The first RUN turns off the automatic cleanup that official Docker images ship with, otherwise apt wipes the cache after every install and the mount is kinda pointless.

Your base image choice changes size a lot. `node:20-slim` strips out docs and build tools and is about 75% smaller than the full image, and `node:20-alpine` is smaller still because Alpine uses musl libc instead of glibc and a much smaller base system. But Alpine comes with real tradeoffs that bite people in production, and i learnt a couple of these the hard way ( >︹<)

- DNS. Older musl only did DNS over UDP with a small size limit, so large responses in Kubernetes failed silently, and it still ignores search domains in `/etc/resolv.conf`.
- Thread stacks are much smaller than glibc's, so apps that assume bigger ones segfault, and [Python had exactly this bug](https://github.com/python/cpython/issues/76488).
- malloc is single lock, which hurts multi-threaded apps, and the [OSRM project](https://github.com/Project-OSRM/osrm-backend/pull/7606) moved to Debian over it.
- Python has no prebuilt musl wheels, so numpy or psycopg2 compile from source, and [Apache Pulsar](https://github.com/apache/pulsar/pull/23366) left Alpine after JVM crashes from mixed musl and glibc libraries.
- Debugging tools like strace, gdb and valgrind arent there by default.

Alpine is safe for Go binaries compiled with `CGO_ENABLED=0`, Rust binaries compiled for the musl target, and simple shell scripts. For Python, Node.js with native modules, Java or anything that relies on glibc specific behavior, stick with Debian slim or distroless images. Put all of these together and a Node.js image can go from ~700MB to under 100MB, so faster pulls, faster deploys and a smaller attack surface.

For really big images, [eStargz](https://github.com/containerd/stargz-snapshotter) lets containerd pull only the parts of an image that actually get accessed, which speeds up startup a lot for images full of model files or datasets, at the cost of a more complex image format and runtime. And [Dev Containers](https://containers.dev/) let you develop inside the same container your CI runs, so if your code works in the Dev Container it will work in CI.

Compression matters more than you would think. Layers travel as gzip tarballs by default, and gzip is single threaded. containerd will decompress with pigz in parallel if its installed, but Docker still compresses with single stream gzip because pigz produces different hashes for identical content. Zstandard is natively multi threaded, decompresses much faster than even pigz and makes smaller files than gzip, which matters because every single pull decompresses.

```yaml
- uses: docker/build-push-action@v5
  with:
    context: .
    tags: myapp:latest
    outputs: compression=zstd,oci-mediatypes=true
```

zstd needs OCI media types, hence `oci-mediatypes=true`, and not every registry supports it equally, but where it does your pods start roughly 2x faster.

Docker also cant cache RUN commands that have side effects outside the container, and this one trips people up. If your build downloads something from the internet, Docker has no way to know if the remote content changed, it only looks at whether the instruction text changed. Thats why pinning versions in your Dockerfile matters. `RUN apt-get install -y curl` might install different versions on different days, but `RUN apt-get install -y curl=7.88.1-10+deb12u5` is deterministic.

### The filesystem underneath Docker matters

Docker uses storage drivers to manage image layers and the writable layer on top of running containers. On most Linux systems the default is overlay2, a union filesystem that puts a writable upperdir over read-only lowerdirs holding your image layers, and for like 95% of use cases its the right choice. But knowing how it works explains a few CI performance mysteries.

Its biggest cost is copy-on-write. When a container modifies a file that lives in an image layer, overlay2 copies the entire file up into the writable layer before applying the write, even if you only change 1 byte of a 500MB file. Thats why databases inside containers without volumes are catastrophically slow on first write, ask me how i know. [This look at OverlayFS performance](https://opslog.dev/blog/overlayfs-deep-dive) showed that writing a new file runs at full disk speed while writing an existing one pays a penalty proportional to its size. Volumes bypass OverlayFS entirely, so use them for anything write-heavy.

The filesystem under overlay2 matters too. Ext4 reserves a fixed number of inodes at format time and every file in every layer needs one, so a CI host with lots of container churn can run out of inodes while it still has plenty of disk space. The error says no space left on device, `df -h` shows free blocks, and only `df -i` tells you the truth, which is super confusing the first time. XFS allocates inodes dynamically from free space and handles concurrent writes and metadata better, so format the Docker data volume of your CI runners as XFS, with `ftype=1`, which overlay2 needs.

```bash
mkfs.xfs -n ftype=1 /dev/your-device
```

[This platform team case study](https://cr0x.net/en/docker-overlay2-slow-writes/) shows what happens when you ignore it. They cached package directories inside the container filesystem, it worked for a bit, then the host started bleeding inodes and every new container began with a fat writable layer, until they moved the caches to a dedicated volume.

Btrfs and ZFS work at the block level, so they skip the whole-file copy-up, but [academic research](https://users.cs.fiu.edu/~raju/WWW/publications/springer_jcc_2019/paper.pdf) found overlay2 consistently ahead under realistic workloads, and ZFS can be [painfully slow for Docker builds](https://blog.chlc.cc/p/docker-and-zfs-a-tough-pair/), so slow that overlay2 on an ext4 formatted ZFS volume beat the native driver lol.

So basically, stick with overlay2 unless you have a specific reason to change, use XFS as the backing filesystem if you control runner provisioning, move write-heavy paths to volumes, clean up regularly with `docker system prune` and `docker builder prune`, and watch inode usage, not just disk space.

On GitHub-hosted runners, image updates can also change the Docker daemon config under your feet. The cross-rs project [ran into this](https://github.com/cross-rs/cross/discussions/1751) when runners switched from the overlay2 driver name to the newer overlayfs one and their tooling broke. The fix was forcing the daemon back to overlay2 in the workflow, which works cuz the kernel still supports both.

```yaml
- name: Fix Docker storage driver
  run: |
    echo '{"storage-driver": "overlay2"}' | sudo tee /etc/docker/daemon.json
    sudo systemctl restart docker
```

### The Arm situation

When Apple released the M1 Macs in 2020 it set off a chain reaction that is still playing out. Suddenly a huge chunk of devs were running Arm on their laptops while most servers were still Intel, and AWS had been pushing Graviton instances for years, so now everyone had a reason to care about building for Arm.

The naive way to do multi-platform builds is QEMU emulation, which Docker Desktop does automatically, and its painfully slow, often 10 to 20x slower than native, which is just not ok for pipelines that run on every commit. The proper fix is building natively on each architecture. buildx coordinates builders through the `--platform` flag and produces a multi-architecture manifest, and Docker pulls the right image for each host automatically.

```yaml
- name: Build and push
  uses: docker/build-push-action@v5
  with:
    platforms: linux/amd64,linux/arm64
    push: true
    tags: myapp:latest
```

The catch is that GitHub Actions hosted runners are all amd64, so for native Arm builds you need either self-hosted Arm runners or a third-party service that keeps pools of both architectures, which pays off once your builds are slow enough.

Cross-compilation is another option for some languages. Go is famously good at it, and Rust can do it too with the right target installed. You compile in a builder stage on the build machine's native architecture, then copy the binary into a minimal base image for the target architecture.

```dockerfile
FROM --platform=$BUILDPLATFORM rust:1.75 as builder
ARG TARGETPLATFORM
RUN case "$TARGETPLATFORM" in \
    "linux/amd64") echo "x86_64-unknown-linux-gnu" > /target.txt ;; \
    "linux/arm64") echo "aarch64-unknown-linux-gnu" > /target.txt ;; \
    esac
RUN rustup target add $(cat /target.txt)
COPY . .
RUN cargo build --release --target $(cat /target.txt)

FROM debian:bookworm-slim
COPY --from=builder /app/target/*/release/myapp /usr/local/bin/
```

`--platform=$BUILDPLATFORM` makes the builder stage run on the build machine's native architecture, and `TARGETPLATFORM` tells you which architecture you are building for, so you get native compile speed for every target. For interpreted languages like Python or Node there is no compile step for your code, so the pain moves to native dependencies, since C extensions still have to be built for each architecture.

## What happens when you push to GitHub?

When you push a commit, GitHub gets the webhook, works out which workflows should run from your trigger conditions, and queues jobs. Each job gets assigned to a runner, a VM that executes your steps. On GitHub hosted runners that VM boots fresh from a big [runner image](https://github.com/actions/runner-images) with Docker, Node, Python and friends preinstalled, but it knows nothing about your project, so every run clones the repo, installs dependencies and downloads caches before your actual work even starts. On a cold hosted runner the real work ends up being a pretty small slice of the job.

<figure class="sd-viz" data-viz="push"></figure>

queue time is the part people forget. During busy periods, or on a plan with limited concurrency, jobs just sit there waiting for a free runner, and i have seen that stretch to 5 to 10 minutes at peak hours. Even once a runner exists, an ephemeral one has to download an API schema, get an OAuth token, create a session and long poll for a job before it starts. [This investigation](https://depot.dev/blog/reducing-queue-time-with-cached-schemas) found the schema (a 50KB JSON map from UUIDs to API endpoints) gets downloaded 3 times on every fresh runner, which pushed the p99 wait to about 40 seconds. Caching 1 schema per organisation and dropping it on disk before the runner starts cut that to about 9 seconds, and a faster timeout and retry on the OAuth call removed the remaining spikes. invisible to users, but its exactly the kind of thing that makes CI feel slow.

Self-hosted runners change the math. The runner can be persistent, so your Docker layer cache and dependency caches survive between jobs and the machine is already warm. The price is that you maintain the infra and its security, and the security part is no joke. Persistent runners pile up credentials on disk over time (cloud configs, Kubernetes secrets, Docker configs, SSH keys, shell histories, infra state files), and anyone who gets code execution can walk the filesystem or scrape secrets out of runner process memory through `/proc`. Theres also a persistence trick where malicious code sets `RUNNER_TRACKING_ID` to zero so the runner stops killing orphaned processes, which can then sit there waiting for the next job's credentials. The usual advice is ephemeral runners that destroy everything after each job, which means losing the warm caches you wanted in the first place. Self-hosted runners that miss updates for more than 30 days also stop getting jobs, so you are signing up for continuous image rebuilds (and since 2026 GitHub charges a small platform fee even for self-hosted minutes, more on that later).

A trick that works really well on self-hosted runners is a RAM disk for the working directory. Disk I/O is often the bottleneck, especially for Rust which writes a crazy amount of intermediate files, and mounting a tmpfs there can cut Rust CI times in half.

```yaml
jobs:
  build:
    runs-on: self-hosted
    steps:
      - name: Setup RAM disk
        run: |
          sudo mkdir -p /mnt/ramdisk
          sudo mount -t tmpfs -o size=16G tmpfs /mnt/ramdisk
      - uses: actions/checkout@v4
        with:
          path: /mnt/ramdisk/repo
```

Hosted runners being ephemeral is a blessing and a curse at the same time. You get a clean environment every time with nothing leaking between builds, and you pay the cold start every single time. Third-party runner services sit in between, giving you faster machines and better caching without running the fleet yourself.

### The caching game

Caching is where the real performance gains live, and also where things get confusing af, because several caches interact in ways that arent obvious (◎＿◎;)

The GitHub Actions cache is the one everyone uses. `actions/cache` saves and restores any directory between runs, keyed by a string you pick.

{% raw %}
```yaml
- uses: actions/cache@v4
  with:
    path: ~/.cargo/registry
    key: cargo-${{ hashFiles('**/Cargo.lock') }}
    restore-keys: |
      cargo-
```
{% endraw %}

How you design the key is the whole game. You want a hit when dependencies havent changed and a miss when they have, so a hash of the lockfile is the standard pattern, and `restore-keys` gives you a partial hit when the exact key is missing. The backend was rewritten in early 2025, so old versions of the cache action just fail now, and you need v3.4.0 or v4.2.0 or newer.

The real limit is size. Each repo gets 10GB of cache, every workflow and matrix job shares it, entries unused for a week get evicted, and once you hit the limit GitHub evicts the oldest entries, which causes misses at the worst possible moments. A few more gotchas worth knowing.

- The cache version is a hash of the compression tool and the cached paths, so a cache made on Windows cant be restored on Ubuntu, and changing the paths makes the old cache unreachable.
- Caches are immutable, so to change the contents you need a new key, which is why lockfile hashes work so well.
- There are upload and download rate limits per repo, which only bite big matrix builds and monorepos.
- Anyone with PR access can read cache contents, so never ever cache secrets. Fork PRs get read only access to the default branch cache, which prevents poisoning, but caches arent signed, so a compromised workflow could still write something nasty.

caches are also scoped to branches, which surprised me a lot the first time. A feature branch can read caches from main, but main cant read the feature branch's caches. Tag triggered workflows get their own scope and cant see branch caches at all, so you test on main with a warm cache, tag a release, and the release build just crawls. The workaround is building release artifacts on the branch before tagging. Pull requests are scoped to `refs/pull/.../merge`, so every new PR starts cold, and fork PRs can read the default branch cache but never write their own.

Cache thrashing is the other classic, the cache gets saved and restored but your install step still takes the full time. Usually its too many unique keys filling the 10GB and evicting the useful ones, like the commit SHA or run ID in the key with no restore keys, which makes a new key every commit that never hits. Use stable keys based on lockfiles and let restore keys handle partial matches.

When 10GB isnt enough, or downloading the cache is the slow part, some third-party runner services mount NVMe backed sticky disks straight into the runner. No network transfer at all, the disk is just attached, so a 6GB cache that takes about a minute to restore from GitHub is there in about 3 seconds. Some providers go further and intercept the GitHub Actions cache requests at the network level, sending them to a colocated cache, so existing workflows get up to 10x faster cache transfers without changing anything. None of this is available on GitHub hosted runners.

Docker layer caching is its own beast. `docker/build-push-action` can use the GitHub Actions cache as a BuildKit cache backend.

```yaml
- uses: docker/build-push-action@v5
  with:
    cache-from: type=gha
    cache-to: type=gha,mode=max
```

`mode=max` matters. By default BuildKit only caches the final image layers, while `mode=max` caches every intermediate layer from every stage, at the cost of more quota. If you hit the 10GB wall or wanna share cache between CI systems, `type=registry,ref=ghcr.io/myorg/myapp:cache` pushes cache layers to a registry instead, trading quota for network transfer. For Rust, the cache you actualy want is sccache, which gets its own section below.

Sometimes you want no cache at all, to debug caching or to pick up security updates. `docker build --no-cache` rebuilds everything, and `docker buildx build --no-cache-filter builder` rebuilds just 1 named stage and keeps the rest.

Docker also hoards build cache over time, so heres a short cleanup cheat sheet.

- `docker system df` first, to see whats actually using disk and how much you can reclaim.
- `docker buildx prune --all` clears build cache, `--filter until=48h` keeps the recent stuff, `--keep-storage 10GB` keeps a budget.
- `docker image prune` only removes dangling images, add `-a` for all unused ones, and the difference can be 2.7GB vs 22GB.
- Volumes are never cleaned up automatically because they might hold real data, so `docker volume prune` is always explicit.
- `docker system prune --volumes -af` is the nuclear option.

The builder also garbage collects in the background, and for big self-managed builders you might wanna tune those policies.

### Remote caching is the next frontier

Local caches have a basic problem, the same task gets re-executed by you, your teammates, your CI and your PaaS, even when every input is identical. Remote caching shares the result instead. The cache is keyed on a hash of the inputs (same inputs, same hash, same output), so if anyone already built it you just download it, and builds become incremental. For monorepos on Turborepo, [remote caching](https://turborepo.dev/docs/core-concepts/remote-caching) can take CI from 6 minutes to 45 seconds on a warm cache.

latency is the enemy here. If downloading the cached result takes longer than rebuilding, the cache is useless, so good remote caches sit behind a CDN and serve artifacts from the node closest to your laptop or your runner.

Rust is a nice example of how these layers stack. Turborepo's task cache is all or nothing for a Cargo crate, so any input change reruns the whole `cargo build`, and on a cold runner that means recompiling everything. The [Turborepo team added](https://github.com/vercel/turborepo/pull/13288) experimental support for serving the remote cache as an sccache backend, so a task cache hit skips the work entirely and a miss still gets its rustc calls served from the compile cache.

```json
{
  "futureFlags": {
    "experimentalCargoSccache": true
  }
}
```

That flag is CI only on purpose. Locally cargo's incremental compilation and a warm target directory already do the job, and the `CARGO_INCREMENTAL=0` that sccache needs would slow down everyone's inner loop.

Bazel has done remote caching for years. A team and its CI share build outputs, which is safe as long as builds are reproducible, the [Bazel docs](https://bazel.build/remote/caching) show how to use any HTTP/1.1 server as the backend, and [bazel-remote](https://github.com/buchgr/bazel-remote) has been in production at a bunch of companies since 2018. Since Bazel 7.4 the disk cache can garbage collect itself with `--experimental_disk_cache_gc_max_size` and `--experimental_disk_cache_gc_max_age`.

The biggest mistake with any remote cache is getting the outputs wrong. If the configured outputs dont match your real build directories, the cache reports a hit and restores stale or incomplete files, and you end up debugging artifacts that were never even built from your code, which is a special kind of pain.

### Third party actions worth knowing about

[This analysis of ~67k workflow runs](https://depot.dev/blog/we-analyzed-66821-github-actions-runs) turned up a handful of actions that actually pull their weight.

- [dorny/paths-filter](https://github.com/dorny/paths-filter) detects which files changed and sets outputs you can use to skip jobs and steps.
- [astral-sh/setup-uv](https://github.com/astral-sh/setup-uv) installs Python dependencies with uv, several times faster than pip, with caching on by default.
- [mozilla-actions/sccache-action](https://github.com/mozilla-actions/sccache-action) sets up sccache for Rust and C++ (more in the Rust section).
- [awalsh128/cache-apt-pkgs-action](https://github.com/awalsh128/cache-apt-pkgs-action) caches apt packages as a fileset, which breaks for packages whose pre and post install scripts matter. `execute_install_scripts` sometimes helps, otherwise you install that package separately.
- [marocchino/sticky-pull-request-comment](https://github.com/marocchino/sticky-pull-request-comment) keeps updating 1 PR comment instead of posting a new one every run.
- [dorny/test-reporter](https://github.com/dorny/test-reporter) turns JUnit or JSON test output into check runs, so you stop grepping `go test` logs for the word fail.
- [taiki-e/install-action](https://github.com/taiki-e/install-action) installs precompiled tools like nextest and just, verifies checksums and attestations, and waits a day or so after upstream releases as a cooldown against supply chain attacks.
- [pnpm/action-setup](https://github.com/pnpm/action-setup) was the most adopted of all, with [codecov](https://github.com/codecov/codecov-action), [dtolnay/rust-toolchain](https://github.com/dtolnay/rust-toolchain) and [oven-sh/setup-bun](https://github.com/oven-sh/setup-bun) close behind.

## Rust in CI is its own special problem

Rust compilation is notoriously slow, and CI makes it worse, a lot worse ༼ ༎ຶ ෴ ༎ຶ༽ Locally, incremental compilation means you only recompile what changed, but CI usually starts from scratch, and a medium sized project can take 10 to 20 minutes to compile cold. Monomorphization, borrow checking and optimization all cost time, much of the compiler is single threaded, and the target directory grows to gigabytes.

Caching the whole target directory with `actions/cache` doesnt work well. Its tied to the exact compiler version, features and profile, it hoards stale artifacts and grows forever, it gets restored as 1 coarse blob even when most of it is useless, and it eats the 10GB quota fast.

[cargo-chef](https://github.com/LukeMathWalker/cargo-chef) fixes the Docker side. It builds a dummy project with only your dependencies first, from a recipe that only changes when Cargo.toml or Cargo.lock change, so the expensive dependency layer stays cached while you edit source code. The limit is that dependencies still compile as 1 unit, so changing 1 dependency recompiles all of them. Throw in sccache and cache mounts and that goes away too, because sccache caches each crate separately.

```dockerfile
FROM rust:1.90 AS build
RUN cargo install cargo-chef sccache --locked
ENV RUSTC_WRAPPER=sccache SCCACHE_DIR=/sccache
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
RUN cargo chef prepare --recipe-path recipe.json

RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=$SCCACHE_DIR,sharing=locked \
    cargo chef cook --release --recipe-path recipe.json

COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=$SCCACHE_DIR,sharing=locked \
    cargo build --release --bin app

FROM ubuntu:24.04 AS runtime
RUN groupadd -g 1001 appgroup && \
    useradd -u 1001 -g appgroup -m -d /home/appuser -s /bin/bash appuser
COPY --from=build --chown=appuser:appgroup /app/target/release/app /usr/local/bin/app
USER appuser
ENTRYPOINT ["/usr/local/bin/app"]
```

The 3 mounts cache crates.io downloads, git dependencies and sccache's compiled artifacts, and the runtime stage is a small image with a non-root user and just the binary. In benchmarks this combination rebuilt a source-only change in about a fifth of the original time.

For non-Docker Rust builds, [sccache](https://github.com/mozilla/sccache) is the answer. It wraps rustc like a shim, derives a cache key from each compilation request and its environment, returns the cached artifact on a hit, and compiles and stores it on a miss. Since it caches individual compilation units in content addressable storage, it works on ephemeral runners, it starts the build right away and fetches only what this build needs instead of waiting for a whole cache blob, and you get hits across branches and even when Cargo.lock changes, as long as the individual crates didnt. The RisingWave project went from about 21 minutes to under 2 with a warm cache, which is kinda insane.

```yaml
- name: Run sccache
  uses: mozilla-actions/sccache-action@v0.0.7

- name: Compile project
  env:
    SCCACHE_GHA_ENABLED: "true"
    RUSTC_WRAPPER: "sccache"
    CARGO_INCREMENTAL: "0"
  run: cargo build --release
```

`CARGO_INCREMENTAL=0` is required cuz sccache cant cache incremental builds, which is fine in CI where you start cold anyway. The GitHub Actions backend shares the 10GB limit and has a second problem. sccache asks the backend about every rustc invocation, big projects get rate limited, and sccache silently treats each 429 as a cache miss, so you get slower builds without any error (ngl this one is evil). For bigger projects point it at S3, GCS or a WebDAV endpoint instead. A nice pattern with a GCS bucket is read-write mode for your main CI and read-only for fork PRs, so outside contributors get cache hits but cant poison the cache.

When hits arent happening, `sccache -s` prints hits, misses and the reasons calls werent cacheable. `crate-type` is expected, because only `rlib` and `staticlib` crates can be cached, and binaries, dylibs and proc-macros go through the linker. `incremental` means you forgot `CARGO_INCREMENTAL=0`. For anything weirder, `SCCACHE_LOG=debug` with `SCCACHE_ERROR_LOG=/tmp/sccache.log` shows the full cache key for every call, and the usual culprits are absolute paths that differ between environments, compiler version changes and feature flag combinations.

The linker is the other bottleneck people forget about. [mold](https://github.com/rui314/mold) parallelises almost every step of linking and is way faster than the default linkers, the mold repo's benchmarks link MySQL in under half a second vs about 11 with GNU ld.

```toml
# .cargo/config.toml
[target.x86_64-unknown-linux-gnu]
linker = "clang"
rustflags = ["-C", "link-arg=-fuse-ld=mold"]
```

mold only targets Linux (the macOS version, sold, was [discontinued](https://github.com/rui314/mold/issues/189) once Apple shipped a faster linker in Xcode 15). Theres also [Wild](https://github.com/davidlattimore/wild), written in Rust and aiming for incremental linking, which the [Zed team](https://github.com/zed-industries/zed/pull/37717) found faster than mold on incremental rebuilds, so they use Wild locally and mold in CI for stability. In some of the same benchmarks the linker choice was in the noise though, because when compilation dominates a faster linker doesnt help. so measure first, always.

### Nightly compiler features for faster builds

2 nightly flags are worth knowing. `-Z share-generics` shares generic code across compilation units, and `-Z threads=8` parses and expands macros in parallel. On the Zed codebase they cut compile time by about a fifth ([benchmarks](https://github.com/depot/zed-test/actions/runs/16731664175)). The catch people miss is that you have to pass them through RUSTFLAGS, switching to nightly alone gives you nothing.

```yaml
- name: Build with nightly features
  env:
    RUSTFLAGS: "-Z share-generics=y -Z threads=8"
  run: cargo +nightly build --release
```

### Cranelift is not ready for most projects

[Cranelift](https://cranelift.dev/) is an alternative backend through [rustc_codegen_cranelift](https://github.com/rust-lang/rustc_codegen_cranelift) that compiles noticeably faster than LLVM by generating slower code, which sounds perfect for debug builds and tests. Sadly it fails on a lot of real codebases. It doesnt support `asm!` and `global_asm!` sym operands, so anything depending on crates with inline assembly breaks, and on Zed it died compiling wasmtime-fiber on exactly that [known limitation](https://github.com/rust-lang/rustc_codegen_cranelift/issues/1204). Debuggers cant inspect locals, SIMD is partial, and mixing Cranelift and LLVM code has ABI issues. The [project goal for production ready Cranelift](https://github.com/rust-lang/rust-project-goals/issues/397) was closed in late 2025 without funding, so there is no roadmap rn. Use it only for projects with no inline assembly, little SIMD and no need for a debugger.

### cargo-nextest is the biggest single optimization

if you only make 1 change to your Rust CI, make it [cargo-nextest](https://nexte.st/). `cargo test` runs test binaries one after another, and inside a binary 1 slow test holds everything up, so cores sit idle while a single long test finishes. Nextest lists every test from every binary first and runs each one in its own process across all cores at once.

<figure class="sd-viz" data-viz="nextest"></figure>

```yaml
- name: Install nextest
  uses: taiki-e/install-action@nextest

- name: Run tests
  run: cargo nextest run
```

On the Zed codebase with a warm sccache it [cut total CI time by about a third](https://github.com/depot/zed-test/actions/runs/16733819334), and Zed's own [release workflows](https://github.com/zed-industries/zed/blob/main/.github/workflows/release_nightly.yml) use it. Its also built for CI, with JUnit output, partitioning tests across runners, archiving test binaries to run elsewhere, retries with backoff and timeouts for slow tests.

```toml
# .config/nextest.toml
[profile.ci]
retries = 2
slow-timeout = { period = "60s", terminate-after = 4 }

[profile.ci.junit]
path = "junit.xml"
```

2 caveats though. Nextest doesnt run doctests, so you still need `cargo test --doc`. And with a cold cache it can be slower than plain `cargo test`, because [a process per test](https://nexte.st/docs/design/why-process-per-test/) has overhead, worst on Windows and macOS, so check that CI is really getting cache hits before celebrating.

2 smaller levers. Profile-guided optimization compiles with instrumentation, runs your tests to collect a profile and recompiles with it, which gives faster binaries for the price of 2 compilation passes, and you have to be a bit sadistic to go this way. And do you really need `cargo build --release` on every PR? Release builds are much slower cuz of all the optimization passes, a debug build plus tests is enough for most CI, so save the release build for when you deploy.

### Fuzzing in CI

With agents writing more and more code, i have been thinking about stronger testing like fuzzing, which found several bugs for me that unit tests never would have. A fuzzer takes a few seed inputs and mutates them forever, keeping the ones that reach new code paths, which makes it great for parsers, decoders, protocol handlers and anything that sees untrusted input (bad lengths, duplicate fields, giant counts, broken UTF-8). For Rust, [cargo fuzz](https://rust-fuzz.github.io/book/cargo-fuzz.html) wraps libFuzzer and saves those interesting inputs into a corpus, and the corpus is the valuable part. The longer it grows the deeper the fuzzer reaches, so starting cold every run basically throws that progress away.

The simplest setup is a smoke test. Build each fuzz target in a matrix job on every push, run it for a few minutes with `-max_total_time=300`, and upload `fuzz/artifacts` when it fails. It gets way better when the corpus survives between runs and several runners explore at once. More runners means more executions, they wander into different corners of the input space instead of getting stuck in 1 local minimum, and when a memory hungry target crashes one machine the others keep going.

The corpus can live in the GitHub Actions cache. Entries are write once per key but restore can match a prefix, so you save with a fresh timestamp key and restore the newest one by prefix, and old corpora age out when the cache fills up.

{% raw %}
```yaml
- name: Restore corpus from cache
  uses: actions/cache/restore@v4
  with:
    path: fuzz/corpus
    key: fuzz-corpus-
    restore-keys: |
      fuzz-corpus-

# After fuzzing...

- id: ts
  run: echo "ts=$(date +%s)" >> "$GITHUB_OUTPUT"

- name: Save corpus to cache
  uses: actions/cache/save@v4
  with:
    path: fuzz/corpus
    key: fuzz-corpus-${{ steps.ts.outputs.ts }}
```
{% endraw %}

To fan out, a matrix starts N runners that each restore the same corpus and fuzz for a fixed time, with `-fork=$(nproc)` so every core inside each runner is busy too. A merge job then downloads all the findings and folds them back with libFuzzer's merge mode, which keeps only inputs that add coverage, and `if: always() && !cancelled()` makes it run even when 1 shard fails.

```yaml
merge:
  needs: fuzz
  if: always() && !cancelled()
  steps:
    - name: Download all findings
      uses: actions/download-artifact@v4
      with:
        pattern: findings-*
        path: all_findings/
        merge-multiple: true

    - name: Merge into corpus
      run: cargo fuzz run my_target fuzz/corpus all_findings/* -- -merge=1
```

On a cron, say 4 runners for 10 minutes every 6 hours, the corpus keeps growing without turning into a budget fire, and over time it turns into a pile of tests you never had to dream up yourself, which is honestly my favourite part.

## Monorepo or not?

A monorepo gives you 1 repo to clone, 1 place for cross-cutting changes and 1 CI config, so updating a shared library and every service that uses it is a single PR. The catch is CI. A naive setup builds and tests everything on every commit, and Google makes that work with Bazel and massive infra that most teams just dont have.

The fix is affected-based builds. The simplest version is path filters on the workflow trigger, the downside being that they drift out of sync with your real dependency graph.

```yaml
on:
  push:
    paths:
      - 'services/api/**'
      - 'packages/shared/**'
```

[dorny/paths-filter](https://github.com/dorny/paths-filter) is a big step up from workflow level filters, because it works per job and per step. Skipped jobs show up as skipped in the UI, and the output can drive a dynamic matrix, which can cut most of the CI time for single package PRs in a monorepo.

```yaml
- uses: dorny/paths-filter@v3
  id: changes
  with:
    filters: |
      backend:
        - 'src/api/**'
      frontend:
        - 'src/web/**'

- name: Run backend tests
  if: steps.changes.outputs.backend == 'true'
  run: pnpm run test:api
```

Be careful though, path filters that skip the full regression suite before merge are a classic source of green PR, broken main. Skip on PRs if you like, but run the full suite on pushes to main.

[Nx](https://nx.dev/), [Turborepo](https://turbo.build/) and [Bazel](https://bazel.build/) understand the dependency graph, so something like `npx nx affected --target=build --base=origin/main` builds only the projects your change touches directly or through dependencies, and their shared caches reuse anyone else's output for the same inputs, which can turn a 30 minute build into a couple of minutes. For huge repos, sparse checkout plus a shallow clone keeps even the checkout fast.

```yaml
- uses: actions/checkout@v4
  with:
    sparse-checkout: |
      services/api
      packages/shared
    fetch-depth: 1
```

Polyrepos avoid all this by keeping each repo small with its own CI, and pay for it in coordination, since cross-repo changes need several PRs and dependency versions have to be kept in sync. There is no universal answer here. Small teams often do fine with a monorepo and simple CI, large orgs often like polyrepos with clear ownership, and the worst option by far is a monorepo without the tooling, where every PR builds everything.

### Accelerating test suites

agentic coding raised the stakes for slow pipelines. When agents write a good chunk of the code, CI runs many more times a day and every wasted minute gets multiplied. Speeding it up is mostly boring work, find the next bottleneck, fix it, move on, and the test suite is usually the first one.

Parallel testing runs tests across the cores of 1 machine, sharding splits the suite into slices that each run on their own machine. Parallel testing is the most underrated option imo, because it needs no infra and yet most suites dont use it. The config Playwright generates sets workers to 1 when the CI variable is set, so every test runs one at a time on exactly the machines where speed matters most, and `go test ./...` runs tests inside a package serially unless they call `t.Parallel()`, leaving 15 of 16 cores idle. Those defaults exist because tests that share mutable state (the same database row, the same signed in user) flake when run together, but isolated tests can use every core. Check the resource graphs. If CPU peaks at 30% you need more workers, not a bigger runner, and if it sits at 100% while tests slow down, the runner is too small for the worker count. You pay for the whole machine either way.

Sharding takes over when 1 machine isnt enough, or when the suite bottlenecks on a shared database or I/O long before it runs out of cores.

{% raw %}
```yaml
strategy:
  fail-fast: false
  matrix:
    shard: [1, 2, 3, 4, 5, 6]
steps:
  - name: Run tests
    run: playwright test --shard=${{ matrix.shard }}/6
```
{% endraw %}

The catch is that every job pays a setup cost before a single test runs (checkout, runtimes, dependencies, browsers, service containers, seed data), and it pays it again on every shard. i like to think of it as job density, the fraction of a job's wall time spent on the work the job actually exists for.

<figure class="diagram"><a href="shard-density.svg"><img src="shard-density.svg" alt="The same 60 minutes of tests with 3 minutes of setup per machine. One machine takes 63 minutes and is 95 percent tests, four shards take 18 minutes and are 83 percent tests, twenty shards take 6 minutes but are only half tests." loading="lazy"></a></figure>

The rule of thumb is to shard as wide as you like as long as every shard stays above roughly 80% density, which means each shard spends at least 4x as long testing as setting up. The real lever is setup time, not shard count. Build images once and snapshot the toolchain into a custom runner image, and the same suite can shard much wider before it starts to hurt.

### Running independent steps in parallel

CI jobs often start as a linear script (check out the repo, install dependencies, start services, wait for them, run the tests), even when most of that work doesnt depend on the rest. Take linting, unit tests and a database backed integration suite. Only the integration tests need the database, so the other 2 can overlap with the database starting up.

<figure class="sd-viz" data-viz="steps"></figure>

The simplest version is starting services early (a detached `docker run` before linting) and only waiting for readiness right before the integration tests. You can go further with background shell jobs, if you are brave.

```yaml
- name: Run all tests in parallel
  run: |
    set -euo pipefail
    pnpm run lint & LINT=$!
    pnpm test & UNIT=$!
    (./wait-for-db.sh && pnpm run test:integration) & INTEG=$!
    STATUS=0
    wait $LINT || STATUS=$?
    wait $UNIT || STATUS=$?
    wait $INTEG || STATUS=$?
    exit $STATUS
```

At that point your workflow is turning into a mini process manager, tracking PIDs, deciding where to wait, preserving the right exit status, and it reads less like a workflow every time you add a branch. Some CI platforms have parallel steps as a first class concept, where independent steps start from the same job state, run together and merge back before the next step. Either way, only parallelise work that is genuinely independent (not branches that write the same files or mutate the same dependency directory), and expect heavy steps to slow each other down a bit as they fight for CPU, disk and cache, even while the total time drops.

For building several Docker images in a monorepo, a matrix fans the work out across runners, so the total time is roughly the slowest build instead of the sum of all of them.

{% raw %}
```yaml
jobs:
  build:
    strategy:
      matrix:
        include:
          - dockerfile: Dockerfile.api
            context: ./services/api
          - dockerfile: Dockerfile.worker
            context: ./services/worker
          - dockerfile: Dockerfile.web
            context: ./services/web
    steps:
      - uses: actions/checkout@v4
      - name: Build image
        uses: docker/build-push-action@v5
        with:
          context: ${{ matrix.context }}
          file: ${{ matrix.dockerfile }}
```
{% endraw %}

Add a `platform: ['linux/amd64', 'linux/arm64']` dimension and you get 1 job per image and platform. `fail-fast` defaults to true and cancels everything when 1 job fails, so set it to false when you wanna see every error at once, and `max-parallel` caps how many jobs run together when they compete for shared resources or would hammer an external service.

## When things go wrong

debugging CI failures is easily one of the most frustrating parts of software development. The build works locally but fails in CI, the error is cryptic, and every fix costs another 10 minute wait.

The first line of defense is good logging. For Docker builds, `--progress=plain` gives you the full build output instead of the fancy animated display, and BuildKit can export OpenTelemetry traces that show how long each layer took and what was cached vs rebuilt, same way you would trace a production service.

```yaml
- name: Build
  run: docker build --progress=plain -t myapp .
```

[act](https://github.com/nektos/act) runs your workflows locally in Docker containers that mimic the GitHub runner. It only supports a subset of features, and complex workflows with matrix builds, reusable workflows or container jobs often dont work, but it still catches a lot of issues without the push wait fail cycle.

GitHub's job summaries are underused too, anything you write to `$GITHUB_STEP_SUMMARY` shows up as markdown on the run page, which is a good home for test results so nobody has to dig through logs. And upload artifacts on failure (logs, screenshots, core dumps, whatever helps) to diagnose stuff that only happens in CI.

Flaky tests are their own problem. Retrying them with [nick-fields/retry](https://github.com/nick-fields/retry) might be controversial, but its definitely pragmatic, and you can run a cleanup command before each retry for tests that leave state behind.

```yaml
- uses: nick-fields/retry@v3
  with:
    timeout_minutes: 10
    max_attempts: 3
    command: pnpm run integration-tests
    on_retry_command: pnpm run cleanup
```

The danger with retries is that they can hide real problems. A test that fails 30% of the time isnt fine just because it eventually passes, so track flaky tests and actually fix them. They hurt even more with merge queues, where 1 flake in a batch evicts the entire batch and rebuilds it.

GitHub Actions also has no native way to cancel all jobs when 1 fails. `fail-fast` only works inside a matrix, so some teams add a sentinel job that cancels the run through the API. Its boilerplate, but it stops you paying for jobs that are doomed to fail anyway.

{% raw %}
```yaml
cancel-if-build-failed:
  needs: [build]
  if: failure()
  runs-on: ubuntu-latest
  permissions:
    actions: write
  steps:
    - name: Cancel workflow
      run: |
        curl -fsSL -X POST \
          -H "Authorization: Bearer ${{ github.token }}" \
          "https://api.github.com/repos/${{ github.repository }}/actions/runs/${{ github.run_id }}/cancel"
```
{% endraw %}

### Looking inside the runner

When a job fails and you cant tell whether it was a flaky test, an out of memory kill or something else, logs only get you so far. Some third party runner services have built SSH access in, with iptables rules that tunnel a port to the VM, a custom DNS service that registers a hostname the moment the VM exists (normal propagation is slower than a CI VM even lives), and key management so only the right people get in. You `ssh runner@vm-abc123.vm.example.sh` into a running job, and it keeps a grace period of just under 5 minutes after the job finishes, since GitHub has an undocumented 5 minute timeout on the job completion hook. On GitHub hosted runners the closest thing is a tmate step that pauses and waits for you, which is kinda clunky.

Memory exhaustion is the most common silent killer. Exit code 137 means SIGKILL from the OOM Killer. On self hosted runners `dmesg | grep -i "oom\|killed process"` shows it, the cgroup's `memory.events` file shows an `oom_kill` counter above zero, and for containers `docker inspect` tells you directly.

{% raw %}
```bash
cat /sys/fs/cgroup/$(cat /proc/self/cgroup | cut -d: -f3)/memory.events
docker inspect <container_id> --format='{{.State.OOMKilled}}'
```
{% endraw %}

The usual causes are the host OOM Killer, Docker memory limits, cgroup v2 limits inherited too low, and concurrent jobs sharing 1 runner, and the fixes are more RAM, less concurrency, looser Docker memory flags or `max-parallel` in your matrix. Printing `free -h`, `df -h` and `uptime` around expensive steps shows it coming. For CPU the signs are slow jobs with no errors and load averages above the core count, and `ps aux --sort=-%cpu | head -10` shows who is eating it.

Test suites leak memory too. pytest-memray markers like `@pytest.mark.limit_memory("24 MB")` and Jest's `--detectLeaks` catch it, and the usual sources are listeners not removed in `afterEach`, timers not cleared, connections not closed and mocks not restored. Datadog's 2024 DevOps Report puts 63% of pipeline failures down to resource exhaustion, so watch CPU, memory and disk I/O per runner.

### The push wait guess loop

the CI debugging experience is painful, like genuinely painful. You edit a workflow file, hope you have not committed some ancient YAML war crime, commit, push, wait, and squint at the logs. was i in the right working directory? did the variable get set in this context? who knows, certainly not me (╯°□°)╯︵ ┻━┻ If the failing step sits at the end of a long job, you get to wait 15 minutes to learn that your latest guess was also wrong.

The debugging strategy most people end up with is a test repo and `git commit -a -m "wip" && git push` until CI works as expected. Its slow and tedious but at least you get real feedback, and your git history turns into a graveyard of commits like fix typo, fix typo again, and fix asdfasdl.

Some third party CI services have started to change this by turning CI into a local closed loop you drive from your terminal. You run a workflow against your current local diff without committing, scope it to 1 job, stop after a specific step, SSH into the machine, fix locally and rerun until it passes. Half the pain isnt even the bug, its the tab olympics between IDE, terminal and logs page, and by the time you have a decent hypothesis you are already cognitively cooked.

Once debugging is just a loop of CLI commands, an agent can handle it. Read the logs, rerun with a stop after the interesting step, SSH in and check reality with `pwd` and `ls`, apply a local fix, rerun, and keep going until the job turns green. And the agent has the 1 thing you dont have in a 6pm debugging session, patience.

### YAML is not a programming language

All this logic ends up in YAML, and the silent failures are the worst part. A typo like `branch:` instead of `branches:` means your workflow silently never triggers, and YAML is case sensitive, so `Shell:` instead of `shell:` is valid YAML that does nothing. If any line of a multiline bash script inside a `|` block starts at column zero, it ends the block and your script gets silently truncated. 2 syntaxes in 1 file where every space means something different, what could go wrong lol.

A pattern that helps is keeping workflows small and having them push artifacts at the end, so later workflows download them instead of rebuilding, and you can test each workflow on its own against artifacts from a previous run.

```yaml
jobs:
  invoke-build-rust:
    name: Build Rust
    uses: ./.github/workflows/build-rust.yml

  invoke-tests-integration:
    name: Integration Tests
    needs: [invoke-build-rust]
    uses: ./.github/workflows/test-integration.yml
    secrets: inherit
```

Notice the `secrets: inherit`. Called workflows dont get secrets by default, so the pipeline works step by step and fails as a whole, fun times. There are many more like this, environment variables behave differently per context, expressions are almost but not quite JavaScript, and `if: always()` runs even when the workflow was cancelled while `if: failure()` doesnt.

The advice that keeps coming up from people who have done CI for years is to put as much CI logic as possible in your own code (shell scripts, make, just, whatever) as long as it runs on a dev machine, avoid YAML wherever you can, and use your own runners if possible. i agree with all 3 tbh.

### Docker and GitHub Actions do not mix well

GitHub lets you run jobs inside a container, which sounds great because you can prepackage all your dependencies into a dev container instead of installing them on every run. in practice its a minefield.

File permissions break constantly. The container writes files as one user while the runner uses a different uid and gid, so you end up sprinkling `chown` everywhere or running everything as root. Runner version 2.332.0 in early 2026 made it worse with stricter ownership checks (`EACCES: permission denied`, git complaining about dubious ownership), and the fix is matching the container user to the host runner user.

```yaml
- name: Get host UID/GID
  run: |
    echo "UID=$(id -u)" >> $GITHUB_ENV
    echo "GID=$(id -g)" >> $GITHUB_ENV

- name: Start containers
  run: docker-compose up -d --user "$UID:$GID"
```

The `$HOME` directory moves too. Your dev container installs tools into `/home/ubuntu`, but inside Actions its suddenly `/github/home`, and tools stop finding their config and caches. `github.workspace` resolves to `/__w` inside containers but to a different path on the host, and since the cache action includes the path in its versioning, a cache saved by a job outside a container cant be restored inside one even when the contents are identical. Actions that touch the host, like sticky disk mounts, need the container in privileged mode with extra environment variables passed through. And the `container` field cant override the entrypoint or run some steps inside and others outside, so for that kind of flexibility you are back to `docker run` by hand.

### The merge queue trap

If you wanna keep your main branch clean, you need a merge queue. Before a PR merges, it gets rebased onto the latest main and CI runs again, so what you tested is actualy what gets merged. GitHub's merge queue does this automatically and sounds great until you set it up, because you usually want CI to run twice, once on the PR to catch obvious issues and auto-fix trivial stuff like formatting, and again inside the queue to verify the final merge.

The queue fires a separate `merge_group` event, so you trigger on both.

```yaml
on:
  pull_request:
  merge_group:
```

The trick people discover after hours of debugging is to name the jobs identically in both phases so GitHub treats them as the same required check, otherwise the queue either never starts or, worse, merges things whose queue job failed. There is ofc a [Stack Overflow answer](https://stackoverflow.com/questions/76655935/when-does-a-github-workflow-trigger-for-merge-group-and-is-it-restricted-by-bran/78030618#78030618) that explains all of this, which you find right after spending a few hours figuring it out yourself (ಠ_ಠ)

`merge_group` also has different context variables. `github.base_ref` and `github.head_ref` are empty and you need `github.event.merge_group.base_ref` and `github.event.merge_group.head_ref` instead, so anything that uses branch names has to handle both cases. Ejections just say "removed from queue", so you end up digging through the temporary `gh-readonly-queue/` branch, and a force push to a queued PR keeps its stale green results for about 30 minutes.

And in April 2026 a regression in merge queue operations silently reverted previously merged code for about 3.5 hours. It only hit multi-PR groups using squash merge, automated monitoring didnt catch it, and customers found out when their code just disappeared. The most basic contract of version control, that what you approve is what merges, was broken silently with a clean green UI and no errors.

## The security nightmare

In March 2025 someone compromised a popular GitHub Action called tj-actions/changed-files. A malicious pull request exploited the `pull_request_target` trigger to steal a SpotBugs maintainer's personal access token, and from there the attackers hopped through SpotBugs and Reviewdog into tj-actions/changed-files, retroactively moved its version tags to a malicious commit that printed secrets from runner memory into the workflow logs, and hit over 23k repos, Coinbase among them.

<figure class="diagram"><a href="supply-chain.svg"><img src="supply-chain.svg" alt="The tj-actions attack as a chain, from a malicious pull request through a pull_request_target workflow, a stolen maintainer token, SpotBugs, Reviewdog and tj-actions/changed-files to over 23,000 repositories printing their secrets. Never checking out PR code in pull_request_target cuts it at the start, pinning actions to a commit SHA cuts it before the repositories, and a read-only GITHUB_TOKEN only limits the leak." loading="lazy"></a></figure>

The attack was live for about a day, and [Semgrep's analysis](https://semgrep.dev/blog/2025/popular-github-action-tj-actionschanged-files-is-compromised/) recommended removing the action from every branch and rotating anything that might have leaked. The usual advice is to pin actions to a commit hash, which almost nobody does because its tedious, and most PyPI packages that use third party actions still reference at least 1 by a mutable tag. The bigger lesson imo is that the Actions security model is complicated enough that even experienced teams get it wrong.

Every workflow gets a default `GITHUB_TOKEN`, and its permissions depend on your repo settings, your workflow file, and whether a fork triggered the run. Before February 2023 the default was read-write access to everything. Now the recommendation is read-only by default with explicit grants in the workflow, or, as the [OWASP GitHub Actions Security Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/GitHub_Actions_Security_Cheat_Sheet.md) suggests, `permissions: {}` at the workflow level and only what each job needs.

```yaml
permissions:
  contents: read
  pull-requests: write
```

The gotcha that trips people constantly is that specifying any permission sets every unspecified one to none, so adding `contents: write` silently takes away `pull-requests: read` and your PR comments start failing. The trigger matters too. `pull_request` runs in the context of the fork with limited permissions, while `pull_request_target` runs in the context of the base repo with full access to secrets, which is useful for labelling PRs from external contributors and a massive footgun if you check out and run code from the PR, which is exactly how the chain above started.

Self hosted runners add another layer. GitHub recommends them only for private repos, since forks of public repos can run dangerous code on your runner. There is a setting to require approval for workflows from external contributors, but the docs dont clearly say whether that makes self hosted runners safe for public repos. The answer is probably yes, but probably isnt good enough for security imo.

### The reliability question

Between May 2025 and April 2026 there were 57 tracked incidents for GitHub Actions, 16 of them major, which makes it the most affected GitHub service at roughly 1 significant disruption a week. Some lasted most of a day, and an Actions outage can freeze a whole engineering workflow.

Some high profile projects have left GitHub entirely. Zig moved to Codeberg in November 2025, with Andrew Kelley citing a bug in the runner's `safe_sleep.sh` script that made runners hang forever at 100% CPU, reported in April and not closed until December, while master branch commits couldnt get checked. Mitchell Hashimoto, GitHub user number 1299, announced that Ghostty was leaving GitHub in April 2026. He kept a journal marking an X for every day an outage affected his work, and almost every day had an X, which is kinda brutal.

Most projects wont migrate, but if your CI is critical to how you work, think about what happens when it goes down. Can you test locally? Can you merge without CI in an emergency? Do you get an alert when GitHub is having issues, before you waste time debugging your own code?

### What CI actually costs

GitHub Actions bills per compute minute. Linux runners are the cheapest, Windows sit in between, and macOS runners cost about 10x Linux. Larger runners cost more per minute but often finish fast enough that the total is the same, like if your build takes 20 minutes on a standard runner and 10 on one twice the size, you pay the same and get feedback 2x faster. The sneaky part is rounding. GitHub rounds every job up to the nearest minute, so 3 jobs of 20 seconds each get billed as 3 minutes, not 1, which hurts workflows made of lots of short jobs.

Since March 2026 there is also a platform fee of 0.002 dollars per minute on all GitHub Actions usage, wherever the job runs. Before that, running jobs on your own infra or a third party service meant paying GitHub nothing, the control plane was free. The fee goes after the graduation churn problem (growing companies move off slow, expensive hosted runners while still using the control plane for free), and it puts a floor under what GitHub earns no matter where jobs run. At the same time GitHub cut hosted runner prices, which makes hosted runners more attractive and self hosting less of an escape. Net effect, CI cost and CI speed are now tightly coupled, and the lever you have left is how many minutes your jobs burn.

The hidden cost people miss is developer productivity. If your CI takes 30 minutes, devs either context switch to something else and lose focus, or sit there waiting and waste time. Cutting that to 5 minutes has an impact thats hard to measure but very real. If you spend 8 hours optimizing your CI and it saves 10 minutes per build on 50 builds a day, thats ~8 hours back every single day, so you break even in about a day.

Thats why platform teams more and more treat builds as infra, the same way you wouldnt accept slow database queries. Instead of asking each team to tune its own builds, they offer build acceleration as a service and track build performance as a core developer experience metric. When you explain the spend to finance, tie it to why you bought the tool (maybe it took you from weekly to daily deploys), the metrics you are responsible for (lead time, success rate, time to recovery, cost per build), and where you are honestly failing.

One more trap, GitHub's usage report doesnt weigh runner sizes, so normalize minutes by core count (a 32 core minute is 16 standard minutes) or you will underestimate usage.

### The hidden costs of self hosting

self hosting sounds nice, full control and no vendor lock in, but after months of wrestling with self hosted GitHub runners many teams learn the hard way that the ops overhead outweighs the benefits.

AMI maintenance turns into a part time job, because compliance typically wants images updated at least monthly, and every update needs patching, testing and a rollout. Rollouts with non ephemeral runners are scary. 1 bad rollout can take down the entire pipeline, rollbacks arent clean because persistent state was already modified, and rerunning the same commit doesnt recreate the same conditions, since a job can pass or fail on artifacts left by some unrelated earlier job. GitLab's security guidance explicitly warns that self managed CI jobs create remote code execution risk, and shared non ephemeral runners make that risk sharper.

The GitHub runner APIs also have documented quirks that bite teams regularly. The REST API can report `busy: false` while a runner is actively executing a job, so autoscalers that trust it terminate instances mid job. The registration token endpoint returns 502s in bursts during spawn spikes, and runners can get stuck in an active state with jobs queued for hours until someone restarts them by hand. The recommended terraform-aws-github-runner module is directly affected by these bugs, and the workaround is strictly ephemeral runners.

Spot instances might save money but make the dev experience bad, one team saw median build times go up by about a third and had to undo it immediately. Making spot work needs checkpointing so jobs can pick up where a predecessor died, persistent caching so more runners dont just multiply cold builds, retries that detect interruption signals and requeue on fresh nodes, and on demand capacity for release builds. Scaling curves eat meetings, and Savings Plans create lock in cuz unused commitment in any hour is just wasted, so commit to 70 to 80% of your minimum baseline in small layered blocks.

Egress costs can blindside you too. NAT Gateway charges for every byte that crosses it, and one team found out their pipeline was running 340 times a day instead of 12, each run pulling and pushing hundreds of megabytes of images and packages, which came to over 10k dollars a month in NAT Gateway charges alone. The fixes are free VPC gateway endpoints for S3 and DynamoDB, interface endpoints for ECR, CloudWatch and Secrets Manager, auditing CI triggers, and Docker layer caching to shrink pulls.

So the actual question is where you want your engineering team to spend its time. With hosted runner prices cut in early 2026, hosted runners are now the best value for most small teams, and self hosting makes sense when you have specific compliance, security or autoscaling requirements and a platform team that actually wants the job.

### Comparing CI providers for Docker

CI providers differ a lot for Docker builds, and it mostly comes down to caching, BuildKit support and native Arm.

GitHub Actions fully supports BuildKit but its caching story is weak. The cache is backed by Azure Blob Storage with limited bandwidth to the runner, the per repo limit evicts old caches in LRU order, which can break layer dependencies and force full rebuilds, and since hosted runners are single architecture, Arm builds go through emulation. CircleCI has built in Docker layer caching on volumes instead of object storage, which is much faster and has a bigger limit, but it costs extra on top of your plan and multi platform builds still need emulation. Google Cloud Build supports BuildKit with no persistent cache between builds, so you pull the latest image and use `cache-from` every time, and there is no Arm compute. GitLab's hosted runners have no persistent layer cache either, and self hosted GitLab, Jenkins and Buildkite make you pick your poison, root for the runner user, Docker in Docker with no cache, or a mounted Docker socket that opens the host to privilege escalation.

[Blacksmith](https://blacksmith.sh/) (my fav btw (◕‿◕)) takes a different approach as a drop in replacement for GitHub Actions runners. Instead of object storage it keeps Docker builder state on persistent NVMe backed sticky disks in Ceph clusters, so theres nothing to serialize or deserialize and a cache restore is a mount, not a download. You swap the standard Docker actions for their equivalents and delete all the `cache-from` and `cache-to` lines, you get native Arm runners instead of emulating through QEMU, and compute is noticeably cheaper than GitHub hosted runners. The tradeoffs are lock in to their specific actions, and running jobs inside containers needs privileged mode and special environment variables to coordinate with their control plane.

The trade boils down to security from isolated builds vs performance from persistent caches and native architectures, and teams that need both usually end up with a third party service that specializes in Docker builds.

### The Buildkite exodus

At some point teams start looking for alternatives, and the pattern is pretty consistent. CI costs grow almost quadratically with the number of engineers, because the test suite grows and more engineers run it more often, GitHub Actions starts feeling slow and unreliable, the merge queue breaks in mysterious ways, and then someone mentions Buildkite.

Reliability is the first argument. The [Buildkite status page](https://www.buildkitestatus.com/) tells a very different story from those 57 incidents, and the architectural reason is that Buildkite splits the control plane from execution, so builds run on your infra, away from multi tenant contention and GitHub's infra failures.

Self hosting is where Buildkite is miles ahead. GitHub's answer is the Actions Runner Controller, which means an EKS cluster, Helm, GitHub App auth, autoscaling, monitoring and IAM, plus Docker in Docker and unreliable webhooks, and it runs jobs in containers instead of VMs, which breaks some workflows. Buildkite's [Elastic CI Stack for AWS](https://github.com/buildkite/elastic-ci-stack-for-aws) is a CloudFormation stack thats almost 1 click, its agents run directly on EC2 instances, and it handles autoscaling, instance storage, agent lifecycle and git mirrors on local disk (the `BuildkiteAgentEnableGitMirrors` parameter), which makes clones a lot faster.

Buildkite also has features GitHub Actions just doesnt have. Test analytics ranks your tests by least reliable and slowest, which GitHub Actions users usually end up buying from a third party observability tool. Automatic retries are a first class part of the DSL, so you can retry a failing test on specific exit codes but never retry a deployment, and see how often each step was retried.

```yaml
steps:
  - label: "Tests"
    command: "tests.sh"
    retry:
      automatic:
        - exit_status: 5
          limit: 2
        - exit_status: 3
          limit: 0
        - exit_status: "*"
          limit: 1
```

The [Buildkite agent metrics](https://github.com/buildkite/buildkite-agent-metrics) project gives you queue times, job durations and agent utilization, which you need to know when to scale. And for regulated industries like healthcare or finance, agents run entirely in your VPC so code and secrets never leave your network, while with GitHub Actions the control plane is on github.com even with self hosted runners, which some auditors dont accept for HIPAA or PCI compliance.

### What is your CI job talking to

something that surprised me is how much time builds spend waiting on the network, and how often a slow build is a network flow nobody knew existed, like the uncached registry, the dependency fetched from the other side of the world, or the browser binary downloaded on every run. Knowing what every job talks to is also the basis for security, because when a dependency turns malicious you wanna know which jobs touched it.

Getting this visibility is hard because the job runs arbitrary code that can become root in the guest, so anything you put inside is in its blast radius. Some CI providers now record every outbound connection per job and even per step from outside the VM, without a man in the middle proxy that would break certificate pinning, and without anything in the guest the workload could see or reconfigure. The neat trick is that everything meaningful is a name but the kernel deals in IPs, so they run their own DNS through a host side proxy that records which names resolved to which IPs, and eBPF programs on the VM's network interface count bytes per destination, which the DNS records map back to domain names. GitHub Actions shows you that your build took 10 minutes, but not that 3 of them were a slow registry pull.

## The bottleneck has shifted

For decades the biggest bottleneck to shipping stuff was writing code, and thats not true anymore. Code and ideas now iterate as fast as you can explain them to an agent, so the bottleneck has moved from writing code to integrating it.

At first we bolted agents onto our existing human centric workflows, for code review and test generation, which was fine while models were hard to trust. Then they got better every couple of weeks, and now teams working with agents see PRs piling up faster than humans can review them, CI queues growing and merge conflicts multiplying. When a dev spent days on a feature, 20 minutes of CI wasnt the constraint. When you can generate a feature in 20 minutes, a 20 minute pipeline is unacceptable.

CI was built around a developer who pushes, opens a PR and context switches to something else while it runs. An agent can write code in seconds, commit it, watch CI, read the results, fix and push again way faster than any CI system was designed for, and it isnt doing something else while CI runs, its just blocked. Every time it has to wait, or a human has to paste CI errors back into it and say fix it, you add friction to a process thats supposed to be autonomous. CI is now in the critical path in a way it never really was before.

For agents a few things matter most. They need to rerun 1 job instead of a 15 step pipeline to validate a 3 line fix, and run real CI on local patches, so they validate before committing instead of pushing broken commits to find out. All the context has to sit behind an API, since agents dont click through dashboards. And it has to be fast at scale, because 1 engineer can run tens of agents on separate branches, all needing CI at once, so queueing and cold starts matter far more than they did for 10 humans.

Teams with 60 second builds make very different decisions than teams with 40 minute builds. They try more things, validate assumptions faster and catch issues earlier, so speed doesnt trade off with quality, it kinda enables it.

Obviously GitHub knows about this shift. In February 2026 they launched [Agentic Workflows](https://github.blog/ai-and-ml/automate-repository-tasks-with-github-agentic-workflows/) in technical preview, what they call Continuous AI. You define intent in Markdown with YAML frontmatter, `gh aw compile` turns it into a hardened GitHub Actions lock file with multiple jobs, trust boundaries and permission gates, and agents (GitHub Copilot, Claude Code, OpenAI Codex or a custom OpenAI compatible engine) handle the judgment heavy work like issue triage, code review, documentation drift and CI failure investigation. Writes like labels, comments and PRs run in separate permission controlled jobs after the agent finishes, with hard limits and sanitization. i havent tried it yet tbh, and it adds a layer on top of your build test deploy pipeline instead of fixing the underlying problem, which is that CI was designed for humans.

### Automating the maintenance burden

If you run custom GitHub Actions runners you probably maintain a fork of the upstream runner images, and keeping it in sync means pulling in dozens of commits, reviewing every change for compatibility and making sure nothing breaks your runner software. The raw time is bad, and the context switch away from deep work is even worse.

Some teams now hand this to an agent. A daily workflow checks upstream, the agent rewrites patch files that no longer apply, a script tests them, and a base session with the history of past breakages (Docker Compose mismatches, PowerShell permission changes, kernel and BuildKit bumps) lets it flag risky changes. Everything comes out as a draft PR with the agent session attached, and the manual work goes from weekly to once in a while.

### Where is this all going?

Security scanning keeps shifting left, with [Snyk](https://snyk.io/), [Trivy](https://github.com/aquasecurity/trivy) and Dependabot checking dependencies and container images as part of CI.

Nix is gaining traction as a way to define reproducible build environments. Instead of hoping your CI runner has the right versions of everything installed, you declare exactly what you need and Nix provides it, so the build you run locally is the build that runs in CI, and no more debugging the difference between Ubuntu as set up in GitHub Actions and Arch as it is on your laptop. i wrote about [getting started with Nix](/writes/2024-07-31-nix/) a while back, and you can check out the Fedimint codebase to see what it can offer. Your workflow becomes a thin wrapper around `nix build` or `nix flake check`, a cache like [Cachix](https://www.cachix.org/) makes anything CI built instantly available locally, and builds are pinned and sandboxed by default. The downside has always been the learning curve, which is no joke ngl.

The nerdy [Hacker News discussion](https://news.ycombinator.com/item?id=43427996) around these pain points is something i can relate to. Every CI platform wants you to break things into steps so it can show its little visualizations, but thats the tail wagging the dog. The build tool should manage and order the build, and CI should just talk to it and show me what it built, in what order, with the logs of each thing.

### The dream

Despite all the pain, GitHub Actions is still the most practical CI system for many projects. Its built into GitHub, it scales automatically, and the ecosystem of actions is huge. But its not the only option anymore, and for teams that have outgrown it Buildkite is worth a look. Migration is real work though, Marketplace actions dont transfer, and GitHub's stated priority is now availability first, capacity second, features third, so we will see if they actually pull it off.

The dream is a CI pipeline that runs in seconds, catches all the bugs and never gives false positives. We are not there yet, but knowing how the pieces fit together, from Docker layers to BuildKit caching to runner architecture to security gotchas, at least gives you a fighting chance. The green checkmark should feel like validation, not a hostage release, and with enough optimization and enough understanding of the system, it can.

<script type="module" src="viz.mjs"></script>
