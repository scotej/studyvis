# Installing StudyVis

StudyVis ships friends-only builds for macOS and Windows. The next release
candidate adds x86_64 Linux AppImage support, subject to the physical CachyOS
sign-off documented below.
macOS and Windows warn on the first launch because their installers do not
carry commercial OS code-signing identities; the steps below explain how to
clear those warnings. The Linux candidate is an AppImage rather than a native
distro package.

> **You only have to do this once.** From v1.5.0 on, StudyVis updates itself — see [Updating](#updating) below.

## macOS (Apple Silicon)

StudyVis requires macOS 11 or later. Optional local AI requires macOS 14 or
later; on macOS 11–13, video study sessions remain available with AI off.

> StudyVis ships an Apple Silicon (`aarch64`) `.dmg` only. Intel Macs are not in the release matrix. (In → About This Mac, "Apple M…" = Apple Silicon.)

1. From the [Releases page](https://github.com/scotej/studyvis/releases), download `StudyVis_<version>_aarch64.dmg`.
2. Double-click the `.dmg`. A window opens showing the StudyVis icon and an Applications shortcut. Drag StudyVis into Applications.
3. Open Finder → Applications and try to open StudyVis. The app is ad-hoc signed and not notarized, so Gatekeeper may block the first launch. On **macOS 15 (Sequoia) and later**, open **System Settings → Privacy & Security**, scroll to the message about StudyVis, and click **Open Anyway**. Authenticate if asked, then confirm **Open**. This approves this app; it does not disable Gatekeeper. On older macOS versions, Control-click → Open may also offer the per-app exception. See [Apple's first-launch instructions](https://support.apple.com/en-us/102445).
4. Subsequent launches do not re-prompt — double-click works normally.
5. The first time you join a session, macOS asks for camera and microphone permission. Allow both. Screen-recording permission is requested separately when you share a screen or turn on AI features.

## Windows 10 / 11

1. From the [latest stable release](https://github.com/scotej/studyvis/releases/latest), download `StudyVis_<version>_x64-setup.exe`. Choose the installer attached to that release; current full releases include the Visual C++ runtime needed by the AI engine.
2. Double-click the installer. **SmartScreen** intercepts: _"Windows protected your PC"_. Click **More info**, then **Run anyway**.
3. Step through the installer (defaults are fine). StudyVis lands in your Start menu and Programs list.
4. The first time you join a session, Windows asks for camera and microphone permission via WebView2. Allow both.

> **Coming from StudyVis 1.4.0 or earlier?** Those shipped as an `.msi`. Uninstall the old StudyVis from Settings → Apps first, then run this installer — otherwise Windows lists two copies. Your identity, friends, and history are untouched by the uninstall; they live in your user data directory, not the program folder.

## Linux (x86_64 AppImage)

The Linux release candidate is an x86_64 AppImage. CachyOS with KDE Plasma on
Wayland is the reference Linux desktop and must pass the release matrix before the
candidate is published. ARM64 Linux and native Arch, Debian, RPM,
Flatpak, and Snap packages are not currently shipped.

### CachyOS runtime prerequisites

On a current CachyOS/Arch installation, install the AppImage mount bridge and
KDE screen-capture services:

```sh
sudo pacman -S --needed fuse2 xdg-desktop-portal xdg-desktop-portal-kde \
  pipewire wireplumber
```

The production AppImage bundles its WebKitGTK, JavaScriptCore, librice,
GStreamer, and sandbox helper runtime. In particular, installing the official
distro `webkit2gtk-4.1` package is not a WebRTC fix: its production build has
the GTK `ENABLE_WEB_RTC` peer-connection binding compiled out. It still exposes
`navigator.mediaDevices`; the missing surface is `RTCPeerConnection`. That
package remains useful as a build-time Tauri development dependency, but the
release candidate does not use it as its production browser runtime.

StudyVis stores private identity keys and optional Hugging Face credentials in
the freedesktop Secret Service, never in its plaintext settings. A user-session
service must own `org.freedesktop.secrets`. If you do not already use a
compatible provider (for example KeePassXC with Secret Service integration
enabled), install and enable one such as `gnome-keyring`:

```sh
sudo pacman -S --needed gnome-keyring
```

Log out and back in after adding a portal or keyring provider so the user D-Bus
session starts it consistently. Installing multiple competing portal backends
can make the KDE picker unreliable; keep `xdg-desktop-portal-kde` as the Plasma
backend.

### Install and launch

1. Once the candidate is published, download its x86_64 `.AppImage` from the
   [Releases page](https://github.com/scotej/studyvis/releases).
2. Put it somewhere both the file and containing directory are writable. A
   stable per-user location makes automatic updates predictable:

   ```sh
   mkdir -p "$HOME/.local/bin"
   install -m 0755 ./StudyVis_X.Y.Z_amd64.AppImage \
     "$HOME/.local/bin/StudyVis.AppImage"
   "$HOME/.local/bin/StudyVis.AppImage"
   ```

   Replace `X.Y.Z` with the downloaded version. A desktop-menu integration
   tool is optional; StudyVis does not require root access to run.

3. When KDE asks, allow camera/microphone access and choose the requested
   screen in the desktop-portal picker. Screen sharing and optional AI capture
   both use the Wayland portal + PipeWire path. StudyVis cannot silently bypass
   or preselect that picker.

The AppImage contains the x86_64 llama.cpp engine with Vulkan acceleration
for compatible NVIDIA, AMD, and Intel GPUs. Auto uses available GPUs; choose
CPU or a particular detected device in Settings → AI. The host must provide a
Vulkan 1.2-capable driver and `libvulkan.so.1`; the AppImage does not bundle
vendor drivers. If no compatible GPU is available, the engine still runs on
CPU. Run the optional benchmark after changing compute hardware and prefer a
lighter model if the measured cadence is not usable.

If only CPU appears, verify that `vulkaninfo --summary` lists your GPU, then
install or repair your distribution's Vulkan loader and vendor driver. On
Arch/CachyOS, the loader is `vulkan-icd-loader`; AMD and Intel use `vulkan-radeon`
and `vulkan-intel`, while NVIDIA's userspace driver supplies its Vulkan ICD.
Driver updates may require a reboot. Reopen Settings → AI after the driver is
working; device discovery refreshes automatically.

It also contains the pinned WebKitGTK 2.54.2 + librice 0.4.3 runtime required
for peer connections. A window opening successfully is not proof that this
runtime works: Linux remains a release candidate until the exact downloaded
AppImage completes the data-channel/media/physical-peer matrix in `PLAN.md` §8.

### FUSE-free fallback

If AppImage reports that it cannot open `libfuse.so.2`, installing `fuse2` as
above is the normal fix. Where FUSE mounting is unavailable by policy, launch
the same download without mounting it:

```sh
chmod +x ./StudyVis_X.Y.Z_amd64.AppImage
./StudyVis_X.Y.Z_amd64.AppImage --appimage-extract-and-run
```

This is the documented but slower candidate launch fallback: it extracts to a
temporary tree on every run. Tauri keeps the original `APPIMAGE` path and uses
that file for updates and relaunch, so automatic update can still work. The
original AppImage and its containing directory must remain writable; extraction
does not bypass that requirement.

### Building on CachyOS / Arch Linux

The source build additionally needs the compiler toolchain and frontend tools:

```sh
sudo pacman -S --needed base-devel bison bubblewrap cmake curl dbus file flex \
  glib2-devel gperf ninja nodejs-lts-krypton npm openssl patchelf python ruby rustup \
  unifdef wayland-protocols webkit2gtk-4.1 xdg-dbus-proxy libayatana-appindicator librsvg xdotool \
  gst-libav gst-plugin-pipewire gst-plugins-bad gst-plugins-base \
  gst-plugins-good libnice
rustup toolchain install 1.97.1 --profile minimal --component rustfmt --component clippy
cargo install cargo-c --version '=0.10.24' --locked
npm ci
npm run tauri dev
```

The same portal, PipeWire, and Secret Service runtime requirements above apply.
Debug builds can install the pinned engine on first AI use; before a
release-profile build, fetch the real sidecar explicitly with
`bash scripts/fetch-llama-server.sh --triple x86_64-unknown-linux-gnu`.

Build complete AppImages in Ubuntu 24.04 using the workflow's declared
dependencies, including `libusrsctp-dev`. Native CachyOS/Arch packaging is not
currently a complete documented path: the private runtime requires standalone
`usrsctp.h`/`libusrsctp`, and staging requires the NSS `.chk` integrity files
provided by Noble's packages. Arch's GStreamer and NSS packages do not supply
all of these inputs. This affects building the complete bundle, not running
the Ubuntu-built AppImage on CachyOS/Arch.

In that Ubuntu build environment, build the pinned browser runtime and package it:

```sh
bash scripts/build-linux-webkit-runtime.sh
npm run build:linux
```

`npm run build:linux` produces an unsigned, non-updater local AppImage and sets
linuxdeploy's `NO_STRIP=1` compatibility mode; Cargo has already optimized the
executable. Official release artifacts use the workflow's pinned Linux build
environment and are signed for updater integrity.

### Cross-platform third-party notices

Every macOS, Windows, and Linux bundle includes the same generated
`THIRD-PARTY-NOTICES.txt` and `THIRD-PARTY-NOTICES.json` Tauri resources. The
generator walks npm's locked production tree and Cargo's normal dependency
closure separately for each release target, then adds the pinned llama.cpp
runtime. It reads no network data: run `npm ci` and populate Cargo's locked
cache first when starting cold:

```sh
cargo fetch --locked --manifest-path src-tauri/Cargo.toml --target aarch64-apple-darwin
cargo fetch --locked --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc
cargo fetch --locked --manifest-path src-tauri/Cargo.toml --target x86_64-unknown-linux-gnu
npm run check-notices
```

`npm run generate-notices` rewrites the canonical root files and their exact
`src-tauri/resources/` bundle copies. The version-bound override manifest covers
vendored Wry's MIT selection, llama.cpp b9095, the Outfit and JetBrains Mono OFL
texts, victory-vendor's omitted root MIT text and all 13 nested d3/internmap
licenses, and locked archives that declare a license while omitting its text.
Missing text, version/license drift, an unused override, or a changed pinned
hash fails generation. After extracting an artifact, run
`npm run check-notice-bundle -- <artifact-root>` to require one co-located notice
pair, byte-compare it with the committed files, and verify the manifest's notice
hash. These gates produce a reviewable inventory; they are not legal advice or
legal sign-off.

Windows also ships the Microsoft Visual C++ runtime's original license document,
attribution, and file/version/hash provenance under its llama runtime resources.
`scripts/stage-windows-vc-runtime.ps1` obtains the unmodified x64 files from
Visual Studio 2022's redistributable directory. After extracting the Windows
installer, `scripts/check-windows-runtime.ps1 -ArtifactRoot <artifact-root>`
checks its DLL dependencies and runs the packaged engine and CPU backend.

### Pinned Linux WebKit runtime

WebKitGTK's GTK release configuration makes `ENABLE_WEB_RTC` follow the
experimental-feature umbrella, which official distro production packages in the
maintained path leave off. `ENABLE_MEDIA_STREAM` remains on: the native distro
probe exposed `navigator.mediaDevices` while `RTCPeerConnection` was undefined.
A Wry runtime preference cannot restore the compiled-out peer-connection
binding. StudyVis therefore builds that binding into a private AppImage runtime,
explicitly reasserts media streams, and keeps the rest of WebKit's experimental
feature set disabled.

The pinned, hash-verified input tuple for runtime revision 10 is:

| Input                              | Pinned source                                                                           | SHA-256                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| WebKitGTK                          | `https://webkitgtk.org/releases/webkitgtk-2.54.2.tar.xz`                                | `a76345b391bef6211fb5ab6cfab2e86b285d18cda17cbb9ade595f1252b86065` |
| librice                            | `https://github.com/ystreet/librice/archive/refs/tags/v0.4.3.tar.gz`                    | `4671e1835f9ab0f8d87e8d9e22b6bfb06f928aeae442841ab81881dff61e3f4b` |
| AppImage runtime portability patch | `scripts/patches/webkitgtk-2.54.2-appimage-sandbox.patch`                               | `320c81d020741208164289fd26e2ccf2db10c5d750ec8a3837ed2444e57434bc` |
| GStreamer core                     | `https://gstreamer.freedesktop.org/src/gstreamer/gstreamer-1.28.8.tar.xz`               | `baa8e86985ad6417cc0ad6e7b79ff2884c6779c8b1c7a6240e7121822c86e524` |
| GStreamer base                     | `https://gstreamer.freedesktop.org/src/gst-plugins-base/gst-plugins-base-1.28.8.tar.xz` | `ade70e3381fcbb024f1f20aa9ede9b5654aeed39d5bd70b1a98f53015e501117` |
| GStreamer good                     | `https://gstreamer.freedesktop.org/src/gst-plugins-good/gst-plugins-good-1.28.8.tar.xz` | `a7670ed900d3d03be744d25c1873b239896e9a82ce6d17f8febc6fffbaee9521` |
| GStreamer bad                      | `https://gstreamer.freedesktop.org/src/gst-plugins-bad/gst-plugins-bad-1.28.8.tar.xz`   | `670d888bde8242579b0d8e91f60cf337aa7be20ca7c315ebfbdd6e5a9218d104` |
| GStreamer rollback delta           | `scripts/patches/gst-plugins-bad-1.28.8-webrtc-rollback.patch`                          | `e3105c73dc2ff3479ecd79320068d112e7370901c48a297288f02cbefcb03799` |
| libnice                            | `https://libnice.freedesktop.org/releases/libnice-0.1.24.tar.gz`                        | `cfb5e8e778534f2f5b3c6f4958a1eb057c6b95c537c0f100817a537cf5d64fcc` |
| Meson                              | `https://github.com/mesonbuild/meson/releases/download/1.7.2/meson-1.7.2.tar.gz`        | `4d40d63aa748a9c139cc41ab9bffe43edd113c5639d78bde81544ca955aea890` |

`scripts/linux-webkit-runtime.env` is the exact source URL/version/hash,
WebKit/GStreamer patch hashes, `cargo-c` version, runtime revision, and AppImage
runtime-directory source of truth.
`scripts/build-linux-webkit-runtime.sh` verifies every download before
extracting it, builds matched GStreamer libraries and curated plugins before
librice/WebKit, applies both named patches, and asserts the effective CMake cache
(`ENABLE_WEB_RTC=ON`, `ENABLE_MEDIA_STREAM=ON`, GStreamer WebRTC + librice +
bubblewrap sandbox on, all experimental features off), and installs the
runtime's provenance/license material. Run it with `--print-manifest` to review
the expected manifest without compiling. Despite its historical filename, the
portability patch covers the full AppImage relocation boundary. It
resolves `WebKitNetworkProcess`, `WebKitWebProcess`, `WebKitGPUProcess`, and the
injected bundle from `studyvis-webkit-runtime/` beside the StudyVis executable,
then uses WebKit's compiled native paths only as fallbacks. The staged locations
are `/usr/bin/studyvis-webkit-runtime/{WebKitNetworkProcess,WebKitWebProcess,WebKitGPUProcess,injected-bundle/libwebkit2gtkinjectedbundle.so}`.
It likewise prefers the packaged `/usr/bin/{bwrap,xdg-dbus-proxy}` beside the
StudyVis executable. It does not weaken or disable the Web/GPU/Network process
sandbox.
It also accepts empty-SDP rollback and restores stable transceiver ownership
after collided offers. Queued sources start only after their exact committed
pad is configured. Live-stream player construction skips viewport suspension
before its URL/source is installed so muted remote video can start normally.
Answers retain supported offered RTP extension IDs,
future sources reserve accepted IDs, and committed per-MID mappings remain
stable. Remote transport/SSRC identity and raw payload-specific feedback stay
out of local codec preferences. Track removal forwards the owning transceiver's
desired direction to GStreamer before stopping its source and
renegotiating (#349). Recycled senders retain their committed input pad and
replacement stream/track identity. Incoming track clients remain live when a
decoder whose own input has received EOS is replaced, with retired callbacks
discarded before its terminal queue drains. Inactive
transceivers end all receive pads they own, including restarted decoders.
Zero-port bundle-only offers start a source only after the matching receiving
MID is accepted in both committed BUNDLE groups. Committed pads retain the
standard media stream ID. Previously unmapped incoming sources use a caps MID
only when a unique active transceiver accepts the payload on the same committed
transport. Accepted SCTP
m-lines survive re-offers before remote channels arrive, and RTX source maps
require a known SSRC. Unbundled answers use distinct ICE credentials per media
section. Native remote candidates wait for their committed media and installed
credentials; verified or pinned-Rice-owned local sockets retain their candidates
in later SDP. Candidate addresses stay out of codec preferences.
The pinned interleave plugin
supplies WebAudio's decoded remote-audio channel processing. It retains recycled media
senders through renegotiation, preserves
advertised stream IDs, and requests the linear BGRA portal format understood
by the bundled PipeWire 1.0.5 plugin. Packaging leaves `libwayland-client.so.0`
to the host EGL driver so a rolling distro's driver cannot load an older
bundled Wayland client by accident.

This is a pinned, reviewable build recipe, not a claim that independent builds
are bit-for-bit identical. Production builds use Ubuntu 24.04, Rust 1.97.1,
`cargo-c` 0.10.24, and the workflow's declared source-build dependency set.
The private runtime builds GStreamer 1.28.8 core/base/good/bad and libnice 0.1.24
using pinned Meson 1.7.2. Noble's 1.24.2 meets WebKit's configure minimum but has
incompatible transceiver and incoming-stream behavior (#312). Only the PipeWire
plugin remains distro-provided; the remaining GStreamer libraries, plugins,
scanner and PTP helper must match the source-built prefix's build IDs.
The curated plugins include JPEG decoding for MJPEG webcams;
the packaged media check exercises that automatic decode path at 1080p.
The Ubuntu 24.04 build baseline retains the AppImage's glibc 2.39 floor.
CI/preview cache keys cover the runtime tuple, builder, librice notice generator,
patch, and toolchain pins, and the verified builder runs after a restore. Tagged
releases deliberately restore no compiled Rust or WebKit state and cold-build
the runtime from the verified tuple. The hosted runner image and Noble apt
indexes remain mutable, so this is a bounded Noble baseline, not a fully pinned
build environment. Stronger future closure would require a snapshot-pinned apt
repository or digest-pinned build container plus a complete build-host dpkg
inventory. The AppImage carries
the resulting libraries, subprocesses, GStreamer helpers/plugins, sandbox
helpers, upstream license texts, librice licenses, and the applied patches. Under
`usr/share/licenses/studyvis-webkit-runtime/`, `BUILD-MANIFEST.txt` records the
exact URLs/hashes, patch, `cargo-c`, compiler policy, effective CMake/Rice and
pkg-config inputs, AppImage-relative process/helper layout, runtime identity,
and payload list;
`WEBKIT-THIRD-PARTY-LICENSES.txt` concatenates the 64 upstream WebKit
license/notice files and `WEBKIT-LICENSE-FILES.sha256` records their individual
hashes. The builder also derives `LIBRICE-THIRD-PARTY-NOTICES.txt` and its JSON
manifest from the exact locked/offline normal-dependency union for the
`rice-proto` and `rice-io` `cargo-c` roots with `capi` enabled. This pair records
the target, root commands, librice `Cargo.lock` hash, direct source
URLs/checksums, and normalized license-text hashes, and remains verifiable after
the extracted source tree is deleted. `GSTREAMER-THIRD-PARTY-LICENSES.txt`
and `GSTREAMER-LICENSE-FILES.sha256` carry GStreamer's separate readable/hash
inventory, alongside its LGPL text, the PTP helper's MPL 2.0 text, and Meson's
Apache 2.0 license.

The builder's `--source-bundle <output.tar.gz>` mode produces the deterministic
corresponding-source archive used by tagged releases. It contains the eight exact
verified WebKit/librice/GStreamer/Meson archives, the PTP license, complete
WebKit/GStreamer patches, pinned env file, build/notice-generation scripts, build
manifest, a reconstruction README, and internal
`SHA256SUMS`. After the tagged workflow's exact-AppImage smoke succeeds, the
draft receives `StudyVis_X.Y.Z_linux-webkit-sources.tar.gz` and the matching
`StudyVis_X.Y.Z_linux-webkit-sources.tar.gz.sha256`; release validation requires
and verifies both. Here `X.Y.Z` is the release tag without its leading `v`, and
the external checksum file contains exactly one `<sha256>  <basename>` entry.
The source archive is a separate release asset rather than being embedded in
every AppImage.

The tagged Linux job also creates
`StudyVis_X.Y.Z_linux-system-sources.tar.gz` and its basename-only `.sha256`
sidecar from the exact finished AppImage. This deterministic bundle inventories
every regular ELF, symlink, SHA-256/build ID, `DT_NEEDED`, and `PT_INTERP` edge;
maps Ubuntu-derived bytes to exact binary/source package versions and Debian
copyright files; downloads and verifies the matching apt source components;
and carries the modeled linuxdeploy/appimagetool/type-2-runtime/AppRun,
GTK/GStreamer hook, and llama.cpp source/notice inputs. An unclassified byte,
missing modeled copyright/source, unavailable exact Ubuntu source version, or
checksum failure stops release creation. The bundle includes the complete
evidence directory for StudyVis's source-built AppImage type-2 runtime revision
2: hash-pinned type2, musl 1.2.5, zlib 1.3.1, decompression-only zstd 1.5.6,
libfuse 3.15.0, squashfuse 0.5.2, and Meson 1.7.2 sources and license texts;
exact Noble gcc-11, clang-14, binutils, CRT, and libgcc provenance; build
metadata; a link map; and hashes for every selected link input. The runtime is
an `x86_64-linux-musl` `ET_DYN` static PIE with no `PT_INTERP` or `DT_NEEDED`.
Its allocator is musl mallocng; mimalloc is neither linked nor shipped. This
completes the pre-SquashFS runtime's static source/notice/link closure. Publication still
downloads and verifies both Linux source pairs, but these mechanical checks are
not legal sign-off and do not make the mutable Noble baseline bit-reproducible.

Because the host package manager cannot update this private copy, every
WebKitGTK, librice, or GStreamer security bump must update the tuple, rebase and re-hash the
patch, rebuild the AppImage and source archive, repeat the packaged checks and
physical matrix, and ship through StudyVis's signed updater. Maintainers are
also responsible for continuing to satisfy all notice and corresponding-source
obligations for the redistributed components.

## Updating

StudyVis updates itself. It checks GitHub for new releases shortly after
launch and every few hours after that, downloads one in the background when
it finds it, and then shows a **"StudyVis X.Y.Z is ready"** banner with a
**Restart now** button. Clicking it takes a couple of seconds — the download
already happened.

It will not interrupt you: no check, no download, and no banner while you are
in a session. Dismissing the banner with **Later** keeps the update waiting;
it stays available in Settings → About until you restart.

Nothing about you is sent in any of this — the requests are anonymous
fetches of a public file. Each update is signature-checked before it is
installed, so a tampered download is rejected. To opt out entirely, turn
**Automatic updates** off in Settings → About; StudyVis then makes no
outbound requests at all beyond connecting you to friends.

**If you ever need to install by hand** — you're on a build older than
v1.5.0, or an update failed:

- **macOS:** download the new `.dmg` and drag StudyVis to Applications, replacing the existing app.
- **Windows:** download the new `-setup.exe` and run it; it upgrades the existing install in place.
- **Linux candidate (once published):** download the new x86_64 AppImage,
  replace the old AppImage in its writable location, and keep it executable. Do
  not replace the live file while StudyVis is running.

Your identity, friends list, and local session history live in your OS data directory — they are preserved across updates and reinstalls.

> **macOS permission re-prompts.** Because the app is not yet signed with an Apple Developer ID, macOS may treat an updated StudyVis as a new app and ask for camera / microphone / screen-recording permission again after an update. Granting it again is safe; this goes away if the app is ever properly signed.

## Troubleshooting

- **macOS, "App is damaged and can't be opened"** — download a fresh copy from the official release and reinstall it. For an unverified-developer or notarization warning, follow the per-app **Privacy & Security → Open Anyway** steps above. A damaged-app warning can indicate changed or corrupted files; do not remove quarantine to bypass it.
- **Windows, SmartScreen does not show "More info"** — make sure you're running Windows 10 1903 or later. Older builds present a different dialog.
- **Linux, AppImage asks for FUSE / `libfuse.so.2`** — install CachyOS package
  `fuse2`, or use `--appimage-extract-and-run` for that launch. The extraction
  fallback is slower, but it still updates the original AppImage when that file
  and its directory are writable.
- **Linux, `RTCPeerConnection` is missing in a dev build** — the distro WebKitGTK
  build has the feature compiled out. Use the pinned runtime and build path
  above; changing a Wry setting or reinstalling `webkit2gtk-4.1` cannot add a
  compiled-out peer-connection binding.
- **Linux, identity or token storage fails** — confirm one Secret Service
  provider owns `org.freedesktop.secrets` in the user D-Bus session. Start or
  unlock gnome-keyring/KeePassXC, then relaunch StudyVis. Installing only the
  development `libsecret` library does not provide the service.
- **KDE Wayland does not show a screen picker, or capture is black** — confirm
  `xdg-desktop-portal`, `xdg-desktop-portal-kde`, and `pipewire` are running in
  the user session, then log out and back in. The picker must be accepted for
  screen sharing and for AI capture.
- **Linux candidate automatic update downloads but cannot install** — move the
  AppImage to a directory you own (for example `~/.local/bin`), ensure both it and the
  directory are writable, and launch that file. This requirement applies to
  both normal FUSE and extraction-mode launches.
- **Camera or mic permission denied at first launch** — open the OS privacy
  panel (macOS System Settings → Privacy & Security; Windows Settings → Privacy
  & security → Camera/Microphone; Linux desktop portal/privacy settings) and
  grant StudyVis access manually, then relaunch.
