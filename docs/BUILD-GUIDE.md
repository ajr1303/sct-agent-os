# Build guide

For the person installing Agent OS for a business. It takes a bare server to a system that is
ready to hand to its owner. When you finish, give the owner [CLIENT-SETUP.md](CLIENT-SETUP.md).

The numbered sections of [RUNBOOK.md](RUNBOOK.md) hold the detail behind each step; they are
referenced as (§n).

Allow about an hour for a first build. Most of it is waiting.

## What to have before you start

| You need | Why | Notes |
|---|---|---|
| A Linux server with sudo | Runs everything | Ubuntu 22.04 or 24.04, or Debian 12. x86_64. |
| 16 GB RAM, 4 cores, 250 GB SSD | Daily business use with social posting | 8 GB / 2 cores / 120 GB is the floor. Use 500 GB if they post video or want long backup history. Social posting stays off under 10 GB of RAM. |
| Outbound HTTPS only | Pulls images, reaches the AI provider | No inbound ports are needed with a tunnel. |
| A Cloudflare account with a domain on it | The web address | Yours, not the client's. One tunnel per server. |
| An AI provider key | The agents' model | Anthropic, OpenAI, OpenRouter and others. |
| An OpenAI-compatible key (optional) | Long-term memory | Memory needs an embedding model. Skip it and add it later if there is none. |
| The owner's name, email and phone | First login and two-step sign-in | The phone is theirs; you do not keep the codes. |

Decide the hostname now. Use one level under your domain, for example
`acme-agentos.example.com`. A nested name such as `acme.agentos.example.com` is not covered by
the free certificate.

## 1. Prepare the server

1. Create the VM with Secure Boot on (§1).
2. Sign in as a user with sudo.
3. Confirm the clock and the outbound connection: `date` and `curl -sI https://github.com | head -1`.

## 2. Create the tunnel

In Cloudflare: Zero Trust, Networks, Tunnels, Create a tunnel, Cloudflared.

1. Name it for the server, for example `agentos-acme`.
2. Copy the token. Ignore the install command Cloudflare shows; Agent OS runs its own
   `cloudflared`.
3. Add four routes (Published application). Replace `acme` with the client's short name.

| Hostname | Service URL | What it is |
|---|---|---|
| `acme-agentos` | `http://proxy:9119` | The dashboard |
| `acme-agentos-paperclip` | `http://paperclip:3100` | The team board, used once during setup |
| `acme-agentos-n8n` | `http://n8n:5678` | The automation builder |
| `acme-agentos-social` | `http://social:4007` | Social posting, for platform sign-in redirects |

## 3. Install

```bash
curl -fsSL https://raw.githubusercontent.com/ajr1303/sct-agent-os/main/get.sh | sudo bash
```

The installer asks its questions in the terminal.

1. How you will reach the server: choose **Cloudflare Tunnel** and paste the token. The prompt
   is hidden; paste once and press Enter.
2. The AI provider and key (Hermes setup). The model chosen here is what tasks run on.
3. Memory: give the OpenAI-compatible key, or choose basic memory.
4. Backups: you can set encryption now or leave it for the owner (step 8).

It prints the dashboard sign-in: `admin` and a generated temporary password. Keep it for step 5
and do not send it over chat or email.

With prebuilt images this takes a few minutes. If they cannot be pulled it builds from source,
about 35 minutes (§2).

## 4. Set the hostnames

```bash
cd /opt/sct-agent-os && sudo ./scripts/set-hostnames.sh acme-agentos.example.com
```

This writes every hostname setting, prints the routes it expects, and runs the update. Check the
four names it prints against the routes from step 2.

## 5. First sign-in and linking

Open `https://acme-agentos.example.com`. If the owner is with you, let them do the welcome
screen themselves (their name, email, a new password, and the reset code). If not, press **Skip
for now**; they will be asked again and you will not know their password.

Then link the two bundled services. Each is done once (§3a).

**The team board**
1. Orchestration, **Open Paperclip**, create the owner account.
2. Back on Orchestration, press **Link my team**. It takes up to a minute.

**Automations**
1. Automations, **Open builder**, create the owner account. n8n signs in by email.
2. In n8n: Settings, n8n API, create an API key. Paste it on the Automations page.

**Social posting** (servers with 10 GB RAM or more)
1. Social, step 1 should already show `https://acme-agentos-social.example.com` as done; the
   hostname script set it. If not, enter it and save.
2. Step 2: open the posting service, create the one login, then press **Close new sign-ups**.
3. Step 3: in the posting service, Settings, Developers, Public API. Copy the key into the box
   and press **Link**.

Platform accounts (step 4 on that page) are the owner's to connect; see the client guide.

## 6. Create the team

On Orchestration:

1. Fill in **About your business**: name, what it does, who it serves. Agents read this.
2. Press **Start from a template** and create the first agents. Give the lead agent the model
   you trust most; routine agents can use a cheaper one (AI models, Model advice).
3. Open Chat and send one real request, for example "Introduce the team and what each of you
   will handle." Watch it appear on Tasks and finish.

## 7. Turn on the safety nets

| Do this | Where | Why |
|---|---|---|
| Set a hard monthly spend limit | The AI provider's own console | The only real dollar ceiling (§9) |
| Turn on the stuck-agent watch | Automations, **Stuck-agent watch**: Check now, then Turn on | Retries and unblocks work without the owner (§15) |
| Two-step sign-in | Account, **Set up two-step sign-in**, with the owner's phone | The owner stores the recovery codes away from the server (§16) |
| Team sign-in, if more than one person | Cloudflare Access in front of the dashboard | One sign-in per person (§11) |

## 8. Backups

On Backups:

1. **Lock your backups**: press **Create recovery kit**, then **Download recovery kit**. The owner
   keeps it. Without it an encrypted backup cannot be opened by anyone.
2. **Keep a copy somewhere else**: connect the owner's storage.
3. Run one backup and see the file arrive in that storage (§13).

Known gap: the social posting service's own data (connected accounts, its media library) is not
in the nightly backup yet. After a restore, the owner reconnects their social accounts.

## 9. Verify

- `df -h /` shows the disk size you provisioned. On a VM whose virtual disk was enlarged after install, the new space is not used until the partition and volume are grown (see "Growing the disk" below).
- The tunnel shows HEALTHY in Cloudflare.
- The dashboard loads over https and Overview shows the business name and a backup line.
- `sudo docker compose ps` shows every service healthy.
- `sudo crontab -l | grep -c agent-os-managed` prints 6. If not, `sudo ./scripts/install-cron.sh`.
- Help shows the version you expect.
- Reboot once (`sudo reboot`) and confirm everything returns by itself (§14).

## 10. Hand over

Give the owner:

- The dashboard address.
- Their sign-in name, and the temporary password in person or by phone if they have not set
  their own yet.
- [CLIENT-SETUP.md](CLIENT-SETUP.md).
- Who to contact for help. This also shows on their Help page.

Keep for yourself: the tunnel name, the server's address, and the date of the first backup.
Do not keep the owner's password, two-step codes or recovery kit unless they ask you to hold a
copy.

## Updating later

```bash
cd /opt/sct-agent-os && sudo ./scripts/update.sh
```

The owner can also press **Check for updates** then **Update now** on Overview. An update waits
for running tasks before it restarts anything (§6, §39).

## Growing the disk

After enlarging the virtual disk in the hypervisor, tell Linux to use it. On the default Ubuntu
layout (LVM on the third partition), with the server running:

```bash
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS   # confirm the disk shows the new size and which partition holds LVM
sudo growpart /dev/sda 3
sudo pvresize /dev/sda3
sudo lvextend -l +100%FREE -r /dev/ubuntu-vg/ubuntu-lv
df -h /
```

Take a checkpoint or backup first. If `lsblk` shows a different layout, do not copy these as
written. A fresh Ubuntu Server install gives the root volume only part of the disk (100 GB on a
larger disk), so run the last command above once after installing the operating system too.

## When something is wrong

1. Help, **Download the diagnostics report**. Keys, addresses and emails are removed.
2. `sudo docker compose ps`, then `sudo docker compose logs --tail 100 <service>` for anything
   not healthy.
3. Troubleshooting in the runbook (§8), and "Agents that stop with an error" (§31).
