# Setting up your Agent OS

For the business owner. Your system is installed and running; this takes you from your first
sign-in to a team that is fully set up. Do the steps in order. Steps 1 to 4 take about twenty
minutes and are the ones that matter most. The rest can be done over the first week.

Everything here is done in the dashboard. You never need to log in to the server.

## 1. Sign in for the first time

1. Open the address you were given and sign in with the temporary name and password.
2. On **Welcome. Set up your account**, enter your name and email, choose your own sign-in name
   and a new password, and press **Save and continue**.
3. **Save your reset code.** Press **Download as a file** and keep it somewhere safe that is not
   this computer's desktop. It is the only way back in if you forget your password.

## 2. Protect the account

Open **Account** (bottom of the menu, under Settings).

1. Press **Set up two-step sign-in** and scan the code with an authenticator app on your phone.
2. **Save your recovery codes** when they are shown. Keep them with your reset code.

## 3. Protect your data

Open **Backups** (under Your systems).

1. Under **Lock your backups**, press **Create recovery kit**, then **Download recovery kit**.
   Keep it with your reset code. Nobody can open your backups without it, including the people
   who installed the system.
2. Under **Keep a copy somewhere else**, connect your own storage so a copy leaves the server
   every night.

## 4. Tell the team about your business

1. Open **Orchestration** (under Your team) and fill in **About your business**. Your agents read
   this before every job, so be specific: what you sell, who your customers are, how you speak
   to them.
2. Open **Plan** (under Work). This is the one page your team works from. Edit it, or ask your
   lead agent in Chat to draft it and then correct it.
3. Open **Agents**. Read what each agent does. Change an agent's instructions here if its job is
   not what you want.

Now try it. Open **Chat** and ask for something real in plain words. Your assistant creates the
task and passes it to the right agent. Follow it on **Tasks**, or watch the team on **Live**.

## 5. Connect your tools

Each connection is optional. Connect what you use; skip the rest. You enter your own logins and
keys on these pages and they are stored encrypted on your server. Never paste a password or key
into Chat or a task.

| Page (under Connections) | What to connect | What your agents can then do |
|---|---|---|
| **Connections** | Your business apps | Read and act in them, with your approval for anything that changes something |
| **Mailboxes** | Your email accounts | Read mail and write replies and new emails, which go out only when you approve them |
| **Bookings** | Your booking app | See appointments and availability |
| **Website** | Google Analytics | Report on your visitors |
| **Messaging** | Telegram, Slack and similar | Let you talk to your assistant from your phone |

Under **Your team**, **Automations** lists the scheduled jobs that run without an agent. They
were connected when the system was installed; you only need to look here to see runs or to
approve a new one.

## 6. Set up social media

Open **Social**. If it says social posting is not running, your server is too small for it; ask
whoever installed the system.

1. Press **Setup**. Steps 1 to 3 are usually done for you. If step 2 or 3 is not ticked, ask your
   installer, or follow the instructions shown in the step.
2. **Step 4, Add your platforms.** Each platform needs a free developer app, created once:
   - Press **Set up** next to the platform and follow the three instructions shown. They tell you
     where to create the app and the exact address to enter there.
   - Paste the app's keys and press **Save keys**. Wait about two minutes.
   - Press **Connect** and sign in to your account on the platform's own page.
   - Come back and press **Refresh**. The account appears under **Accounts**.
3. For Facebook and Instagram, also add your social address's domain under App settings, Basic,
   App Domains in the Meta app. Facebook refuses the sign-in without it.
4. For Discord, Slack and Pinterest, press **Posts go to** on the account and choose the channel
   or board. For Discord, give the bot's role **Manage Channels** in your server settings if you
   want your agent to be able to create channels.

Then use it:

- Type what you want in the box beside your social agent, for example "three posts about our
  holiday hours". The drafts come back as cards.
- To post a picture or video you already have, upload it to a project on the **Projects** page and tell
  your agent which project and file to use, for example "post the video intro.mp4 from my project
  Spring launch". Or attach it in the box beside your agent.
- Each card shows the post, where it is going, when, and why. Press **Approve**, **Edit first**
  or **Decline**. Nothing is ever published without your approval. **Edit first** lets you change
  the words, the time, and which accounts the post goes to: untick an account to take it off.
- Your agent can also ask to make a change, such as creating a Discord channel or cancelling a
  scheduled post. Those are cards too, and nothing happens until you approve.
- **Calendar** shows what is coming up and what went out. **Results** on each account shows how
  it is doing.

For Discord, your agent can also read the server's layout and recent messages to plan how to run
it, and propose tidy-ups (rename a channel, set a topic, add a category, pin a message) for your
approval. Reading needs **Message Content Intent** turned on for the bot in the Discord developer
portal. Messages your members wrote are sent to your AI provider when the agent reads them.

For Facebook and Instagram, connect **Facebook and Instagram: reading and replies** under Accounts.
The card shows one address to add to your Meta app first. Your agent can then read your past
posts and comments and propose replies, which you approve like a post. What the public wrote is
sent to your AI provider when the agent reads it.

What it cannot do yet: read or answer direct messages, or reply to comments on platforms other
than Facebook and Instagram. Answer those on the platform.

## 7. Add your computers and network

Open **My devices** (under Your systems). This is optional and mostly for businesses whose
agents look after IT.

1. **Add a computer**: follow the instructions shown to run the small reporter on each machine.
   It reports health, disk space and backup results. It does not give remote control.
2. **Network** and **Monitoring**: connect your UniFi controller or Checkmk site if you have one.

### Logins for your servers and devices (the vault)

On **Connections**, the **Vault** section at the top is the one place to give your agents a login
for a server, storage box or network device. Press **Add a login**, type the address, user name and
password, and save. The password is encrypted and your agents never see it: when one needs to do
something on that machine, the exact command appears in **Needs You** for you to approve, and Agent
OS signs in and runs it. Never type a password into Chat, a task or a comment.

Each agent has its own vault, and there is a shared one for everybody: choose **Whose vault** when
you add an item. An item can be a server or device login, a file share login (a NAS or Windows
share, which the agent can list and read but not change), or a private note. An agent's profile on
the **Agents** page has a link straight to its vault.

Leave **Ask me each time** on for admin logins. Turn it off only for logins that can do no harm,
such as a read-only account.

### Pictures and video

Ask for a video, reel or clip in Chat or on the Social page and you get one.

- **Built in, no setup:** animated videos of text, graphics and your own pictures, up to 60
  seconds, with background music if you ask for it. Good for announcements, tips and branded
  reels. No cost per video.
- **Designed pictures and carousels, also built in:** post graphics, quote cards and swipeable
  carousels of up to 10 slides, with your exact words. No cost per picture.
- **Your brand kit:** tell the Chat assistant your colours, typefaces, tagline and website once,
  attach your logo, and say "save this as our brand kit". Every picture and video your team
  makes after that uses them.
- **Filmed footage:** realistic clips with sound. On **Account**, open **Video generation**, choose
  a service (MiniMax, or fal.ai for a choice of models), pick the model and paste the API key from
  that service. Each video is billed by that service, by the second.

**Image generation**, also on Account, works the same way for pictures.

## 8. Keep costs in view

1. Open **AI models**. Under **Model advice**, see whether a cheaper model would do for agents on
   routine work.
2. Open **Usage** now and then to see what each agent and provider has cost.
3. Set a monthly spending limit in your AI provider's own account. That is the only hard limit.

## Day to day

| You want to | Do this |
|---|---|
| Give the team work | Say it in **Chat** |
| See what needs you | **Overview** or the top of **Tasks**. Each decision has buttons. |
| See who is doing what | **Live** |
| Find a report or draft | **Files**, or the task it came from |
| Approve social posts | **Social** |
| Fix something the assistant remembers wrongly | **Memory** |
| Update the system | **Overview**, Check for updates, then Update now |
| Use it on your phone | Open the dashboard in your phone's browser and add it to the home screen |

## What your agents will and will not do without you

They work on their own: researching, drafting, checking systems, preparing replies. They stop
and ask before anything that leaves the building or cannot be undone: publishing a post,
sending a message as you, spending money, changing a system. You answer with a button.

If an agent stops, the system retries by itself and splits work that is too big. You are only
asked when it cannot recover, and the card says why in plain words.

## If you get stuck

- **Help** (under Settings) explains each page and shows who to contact.
- Forgot your password: press **Forgot password?** on the sign-in page and use your reset code.
- Something keeps failing: on Help, press **Download the diagnostics report** and send it to your
  support contact. It contains no passwords, keys or message text.

## Setup checklist

- [ ] Own password set, reset code saved
- [ ] Two-step sign-in on, recovery codes saved
- [ ] Recovery kit downloaded, off-site backup connected
- [ ] About your business filled in, Plan reviewed
- [ ] First request sent in Chat and finished
- [ ] Email, bookings and other tools connected
- [ ] Social accounts connected, first post approved
- [ ] Spending limit set at the AI provider
