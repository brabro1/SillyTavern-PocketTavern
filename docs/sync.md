# Syncing Phone and Desktop SillyTavern

Pocket Tavern supports three ways to keep your phone and computer in sync — from zero-copy live sharing to full offline two-way syncing between two separate SillyTavern installs.

> [!IMPORTANT]
> **Run the same SillyTavern version on every device you sync.** SillyTavern 1.20 saves the character filters of lorebook entries in a new format that 1.19 cannot read: a lorebook synced from 1.20 to 1.19 loses its filters there, and saving it on 1.19 can bring that loss back. Update every device before you sync (this does not apply to Option 1, where all devices use one SillyTavern).

---

## Option 1: Live Sync (Recommended — Zero Copying)

If your computer stays on while you chat, you do not need to copy files at all. Run SillyTavern on your computer and open its address from your phone (Android, iPhone, or iPad). Both devices share the exact same live characters, chats, lorebooks, presets, personas, settings, and extensions.

1. On your computer, open SillyTavern's `config.yaml` and set:
   ```yaml
   listen: true
   whitelistMode: false   # or add your phone's IP / Tailscale subnet to whitelist
   basicAuthMode: true    # recommended whenever whitelistMode is false
   ```
2. Restart SillyTavern.
3. **At home (same Wi-Fi):** open `http://<your-pc-local-ip>:8000` on your phone.
4. **Anywhere in the world (private VPN):** install free [Tailscale](https://tailscale.com) on your PC and phone, sign in to the same account, and open `http://<your-pc-tailscale-ip>:8000` from anywhere.
5. In your phone browser, install it to your home screen (**Settings → About → Install as an app** on Android, or **Share → Add to Home Screen** on iPhone/iPad).

If you run a local model on another machine, SillyTavern 1.20 blocks its address (such as `192.168.1.20`) once `listen` is on. Add it to `privateAddressWhitelist.allowedRanges` in `config.yaml` ([SillyTavern's guide](https://docs.sillytavern.app/administration/config-yaml/#private-address-whitelisting)). A model on the same computer as SillyTavern (`localhost`) is not affected.

---

## Option 2: Full Two-Way Sync Between PC and Android Termux (`termux/sync.sh`)

If you run **two separate SillyTavern installations** (one on your PC and one offline in Android Termux), Pocket Tavern ships a dedicated sync helper (`termux/sync.sh`) that safely syncs **all** of `SillyTavern/data/` (characters, chats, group chats, lorebooks, personas, presets, themes, backgrounds, user settings, and extensions) plus optional global extensions (`public/scripts/extensions/third-party/`).

### One-time setup in Termux

```bash
bash ~/SillyTavern/data/default-user/extensions/SillyTavern-PocketTavern/termux/sync.sh --setup
```

The wizard lets you pick between two methods:

1. **Direct over Wi-Fi or Tailscale (`rsync` over SSH)** — fastest and private:
   - Enable OpenSSH Server on Windows/macOS/Linux (or use Tailscale SSH).
   - Enter your PC address (e.g. `alex@192.168.1.50` or `alex@my-pc.tailnet.ts.net`) and PC SillyTavern path.
   - Tip: run `ssh-copy-id alex@your-pc` once in Termux so syncing needs zero passwords.
2. **Shared Sync Folder (Syncthing / FolderSync / Nextcloud)**:
   - Run `termux-setup-storage` once in Termux.
   - Point Syncthing on your PC at your PC's `SillyTavern/data` (or a dedicated sync folder) and on Android at `~/storage/shared/SillyTavernSync`.
   - `sync.sh --setup` automatically writes a clean `.stignore` skipping `cache/`, `thumbnails/`, `backups/`, and `*.tmp` so Syncthing never creates conflict clutter.

### Daily use (one tap)

Setup adds a **`Sync SillyTavern`** shortcut for **Termux:Widget**:
- Stops local Termux SillyTavern cleanly so open chat files are never corrupted.
- Snapshots local `settings.json` before pulling.
- Runs a safe **two-way sync** (`rsync -au` — newer files win on either side without deleting chats from the other device).
- Restarts Termux SillyTavern automatically.

Useful flags from Termux:

```bash
bash sync.sh --status   # Dry-run preview (shows what would sync without changing anything)
bash sync.sh --pull     # Only pull newer files from PC → Phone
bash sync.sh --push     # Only push newer files from Phone → PC
bash sync.sh --remove   # Undo saved config and shortcut
```

---

## Option 3: Instant Pocket Tavern Settings Transfer

To copy just your Pocket Tavern look and preferences (theme, accent colour, reading font, chat look, background dim, layout, Draft helper config, and switches) between any two browsers or devices:

1. Open **Settings → Pocket Tavern → Sync across devices**.
2. Tap **Export settings file** (or **Copy settings JSON**).
3. On your other device, open the same screen and tap **Import settings file** (or **Paste settings JSON**).

No API keys or chat messages are included in the exported Pocket Tavern settings file.
