# Changelog

All notable changes to Suburban Cyber Agent OS. Dates are UTC.

## [0.108.3] — 2027-01-01

Starting a task again no longer strands the tasks waiting on it
- **Why.** Starting a stuck task fresh makes a new task and cancels the old one. Tasks that were waiting on the old one went on waiting on a cancelled task, which the board never wakes, so they sat blocked with nothing to show why.
- **Now.** Before the old task is closed, every task waiting on it is moved to wait on the new one, keeping anything else it waits on. This applies to every fresh start: yours from a card, the lead agent's, and the automatic ones.
- Not changed: tasks already stranded by an earlier restart are not found and fixed by this update.

## [0.108.2] — 2027-01-01

Work on real machines no longer gets parked where you cannot see it; approve once and don't be asked again
- **Why.** On a busy install 130 tasks sat blocked while the owner's list was empty. Agents needed the owner for work on real servers (installing tools with an admin login, a new maintenance window), but Agent OS treated those questions as "operating decisions" and refused them. The agent then wrote the question in a comment, which the owner never sees, and parked the task. Stuck tasks were sent to the lead agent, whose own question was refused the same way.
- **Questions about real machines reach you.** Installing software, an admin login, a restart, downtime, a maintenance window, and firewall, DNS or network changes are now recognised as yours to approve.
- **The lead agent can always get a question to you,** with no daily limit, even when it names none of the usual subjects. It is where stuck work lands, so it must not be a dead end.
- **Approve, don't ask again.** A decision card has a second approve button. Press it and your yes is kept as a note in your name on the Brain page ("Standing approval - ..."). The same question later, from any agent on any task, is answered from that note and never reaches you. Remove the note to withdraw it. Agents cannot create, edit or retire one.
- **Never standing:** money, deleting data, passwords and access, hiring, live trading, and anything only you can do. Those are asked every time, and the button is not shown.
- **Every yes and no teaches the team.** A plain Approve is now kept as a lesson too, with your own words first, and is handed to later tasks on the same subject. It shows how you decide; it is not permission to repeat the action without asking.
- How narrow it is: a standing approval answers a question that is worded much like the one you approved. It does not stretch to a change the note never named, and Agent OS does not guess wider patterns from your answers.
- **Agents are told not to park a task with the question in a comment.** They decide and carry on, or hand it to the lead.
- Still refused for everyone, the lead included: asking leave to look or to carry on, and an ask that promises more asks.
- Not changed: tasks already parked are not reopened by this update. Ask the lead agent to go through them; its questions will now arrive.

## [0.108.1] — 2026-12-31

Schedule social posts up to a year ahead
- **Why.** A post could not be dated more than 14 days out, and only 40 drafts could wait for approval. Asking for a post on every holiday of the year was turned into a weekly workaround. The 14-day rule was written for changes to real systems, where a date two months away is more likely a typo than a plan, and social posts had inherited it.
- **Now.** A social post can be dated up to 400 days ahead, by an agent or when you edit a draft, and 100 drafts can wait at once. The Social page's calendar shows everything scheduled, not only the next 60 days.
- Changes to connected apps and devices are still held to 14 days.
- Worth knowing: a post scheduled months ahead is sent by the posting service on its date. If that account's connection has expired by then (some platforms expire after about two months), the post fails and shows as failed on the Social page, so reconnect accounts when the page asks.
## [0.108.0] — 2026-12-30

The team learns from its own work: lessons are kept and handed to the next task
- **Why.** On a busy install only two of two dozen agents ever opened the Brain, because using it was left to each agent to remember. What was saved were records of tasks, not lessons, and nothing showed whether the team was getting better.
- **Lessons on closing.** When an agent finishes a task it can pass a lesson: a mistake to avoid, the step that worked, how the owner wants it done. Agent OS saves it to the Brain, tagged "lesson" and tied to the task.
- **Your "no" is remembered.** When you decline a proposal, what was proposed and what you wrote are saved as a lesson, so the team does not propose the same thing again.
- **Every new task starts with what the team knows.** Agent OS looks in the Brain for notes that bear on the task and puts up to four in the task's brief, lessons first. The agent does not have to remember to look. They are shown as reference from colleagues, not as instructions.
- **You can see it.** The Brain page has "Learning, last 7 days": lessons saved, tasks that started with notes, agents using the Brain, and questions that reached you, each against the week before.
- Never handed out: notes you marked owner-only, and notes that came from outside the business. A lesson holding a password or key is not saved.
- What this is not: the AI models themselves do not change. The team improves because what it has learned is written down and put in front of the next agent. Lessons are only as good as what agents write, so open a few on the Brain page and remove any that are wrong.
- **A daily tidy-up.** Once a day, when at least three new lessons have come in, the lead agent (the CEO role) is given them next to the older lessons they resemble, and merges duplicates, sharpens vague ones and retires wrong ones. A retired lesson stays in the Brain with its history and is no longer handed to new tasks. Agents cannot retire what you said no to, a note you wrote, or one you pinned. It costs one run of the lead agent a day; you can switch it off on the Brain page.
- Not included yet: lessons drawn from failed runs, and a button on the Brain page to bring a retired lesson back (edit the note and change its tag from retired to lesson).

## [0.107.0] — 2026-12-30

Change which accounts a draft post goes to, and no more picture posts aimed at YouTube
- **Edit first now covers the accounts.** On a waiting draft, "Edit first" lists every connected account as a tick. Untick one to take it off the post, tick another to add it. "Save changes" keeps the draft waiting; "Save and approve" sends it.
- **Picture posts cannot be drafted for YouTube.** YouTube takes video only. An agent that drafts pictures or a carousel with YouTube among the accounts is now refused when it writes the draft and told to redraft, so the post never reaches you in a state that cannot be sent. The same rule applies to your own edits, and the editor shows the reason next to the account.
- A draft that failed before ("You need one media") loses that note once you save a change to it.
- Not included: choosing a Discord, Slack or Pinterest channel, or a Reddit subreddit, from the editor. An account of those kinds can be taken off a post here, but adding one still needs a new draft. Drafts already made with YouTube on a picture post are not changed for you: untick YouTube on each.

## [0.106.1] — 2026-12-29

The hourly task limit is yours to set, and starts at 100
- **Why.** One counter covered every task created on the install: Chat, every agent, daily ideas, hand-overs and each part of a split task. It was fixed at 20 an hour, which a team of a dozen agents reaches in ordinary work. After that, agents were told to stop creating tasks.
- **Now.** The Orchestration page has "How many tasks the team may create in an hour": 20, 50, 100, 200 or 500, starting at 100. It shows how many were created in the last hour and applies straight away.
- The parts of a split task no longer count (a split makes at most 8 and a part cannot be split again).
- When the limit is reached, the agent is told how many minutes until the next task can be created, to carry on with the work it has, and to tell you that you can raise it.
- It remains a brake on a runaway loop. The count restarts when the service restarts, as before.

## [0.106.0] — 2026-12-25

Approved once is approved: far fewer questions reach the owner; agents may look at your machines without asking; scripts on request
- **Why.** On a busy install 122 questions reached the owner in two weeks. Many asked leave to look at something or to carry on with a report, asked again for the next phase of a plan already approved, or put the same fix to the owner twice from two tasks. Every command an agent ran on a server through the vault needed its own tap.
- **Looking never needs you.** An agent that asks leave to read, check, write a report or carry on with work under way is told to do it. Nothing reaches you.
- **One ask for the whole plan.** An ask that promises more asks ("each asked separately") is sent back to be made once, with every step named. Your Approve covers all of it.
- **An approval is remembered for 14 days.** A further go-ahead question on a task you approved is refused, and the agent is shown what you approved. The same question from another task is not asked a second time.
- **Approve for this task (vault).** A command card for a task has a second button. Press it and further commands on that login for that task run without asking for 8 hours. Each one is still listed under Recent use in the vault. Plain Approve still covers one command.
- **What still reaches you every time:** something only you can do (add a login, pay), a change the approved plan never named, and money, deletion, passwords, hiring or a security matter the approved question never mentioned. Sending email, posting to social, switching an automation on, hiring and changes to connected apps keep their own approval cards, unchanged.
- **Fixed on the way:** a question about "deleting" something was not recognised as yours to decide (only the word "delete" was), so the agent was told to decide it itself. It now reaches you.
- **Agents can run their own scripts, if you turn it on.** In a task run the engine refuses every Python script and every command it flags as risky, because nobody is there to approve it. Each refusal stops the work or becomes a question for you. Add `AGENT_COMMANDS=run` to `.env` and update, and they run. It is off unless you turn it on. The engine's short list of catastrophic commands, and any never-run rule you wrote yourself, are refused either way.
- **Let agents look without asking (vault).** A server or file-share login has a new tick, on for logins you add from now on and off for the ones you already have. With it, commands that only look (list files, disk space, what is running, service status) run at once. Anything that changes the machine still waits for your approval, where "Approve for this task" covers a bigger job. Only a short list of programs that cannot change a machine counts as looking; a redirect, a loop, an unknown program, input sent to a command, or a path that looks like passwords or keys is asked about as before.
- **Hourly snapshots of the agents' folder.** Everything a script can write to is the engine's data folder (files, notes, skills, settings, chat history). `scripts/engine-snapshot.sh` copies it every hour into `backups/engine-snapshots/`, keeps the newest 24 plus one a day for a week, and can put back one file, one folder or the whole thing. Unchanged files are shared between snapshots, so they take little space. It needs `rsync` for that; without it only two full copies are kept.
- Not included: restoring a snapshot from the dashboard (it is a server command for now), and a snapshot taken at the moment before each script (they are hourly, so a bad command can cost up to an hour of the agents' own files). Snapshots stay on the server; the nightly backup is still the copy that survives losing the machine.

## [0.105.2] — 2026-12-24

A used-up AI plan is named plainly, Chat can say why work stopped, and Chat no longer freezes for five minutes
- **A used-up plan.** When an agent's subscription plan has spent its allowance for the current window, the provider answers "usage limit reached" until the window resets, usually a few hours later. Agent OS read that as "busy or rate-limited" and retried within minutes. It now says the plan's allowance is used up, retries on a slow clock (30, 60, then 120 minutes), and tells you the two ways forward: wait for the reset, or move the agent to another provider under Agents > Change model.
- **Chat knows why an agent stopped.** Asked why work kept stopping, the chat assistant had no way to see Agent OS's own findings and guessed. Its list of agents now says which agents cannot work right now, why, and what fixes it, and it is told to give that reason and not guess.
- **Chat no longer freezes on a refused command.** When the engine flags a server command as risky it asks a person and waits five minutes. The Chat page cannot show that question, so the assistant sat silent for five minutes and the command was refused anyway. The wait is now 15 seconds, in Chat and in task runs. The command is still refused; the assistant is told not to retry it or route around it. A wait you set yourself is left alone.
- Not included: Agent OS does not know the exact time a plan resets, because the provider's answer as it reaches the team board does not carry it. Switching an agent to another model automatically when its plan runs out is not done either.

## [0.105.1] — 2026-12-24

You choose how long an agent may work in one go
- Every agent run was being cut off after 10 minutes, whatever the job. That limit is the team board's built-in default; Agent OS had never set it, and there was nowhere to change it. A big job simply stopped part-way.
- New on the Orchestration page: **How long an agent may work in one go**. Choose 10, 20, 30, 45, 60, 90 or 120 minutes. The new default is 30.
- The choice is applied to every agent straight away, to each new hire, and again after every update, so no agent is left on the old limit. It takes effect from each agent's next run.
- A limit is kept on purpose. With none, an agent stuck in a loop would run, and spend your AI plan, for hours.
- Tasks now tell the agent the real length to aim for (about two thirds of the limit) and to work in small batches, saving after each one, so a run that is cut off loses nothing.
- When a run does run out of time and Agent OS restarts the task, the note to the agent now says how long a run lasts and that its earlier work in that conversation is still there, so it carries on and does not start over.
- Not changed: one part of a split job still cannot be split again. If a part is too big it closes saying exactly what is left.

## [0.105.0] — 2026-12-22

Microsoft 365: OneDrive, SharePoint files, Excel, Outlook calendar and mail
- New on the Connections page: **Microsoft 365**, connected by signing in with Microsoft, the same way Google Workspace is. You register an app once in your own Microsoft Entra directory (the card lists the five steps and the redirect address to paste), then press Sign in with Microsoft.
- **Files.** Agents can find files in OneDrive, and across SharePoint for a work account, and read Word, Excel, PowerPoint, PDF and text files and pictures. A pasted OneDrive or SharePoint link works as well as an id.
- **Excel.** A workbook's tabs and cells can be read, and rows added below the last used row.
- **Creating.** A new Word document, a new Excel workbook, a new folder, and a file uploaded from a project or a task. A name that is taken gets a number added; nothing is overwritten.
- **Calendar.** Agents can see the Outlook calendar and add an event with no guests. The Bookings page can show it too (provider "Outlook calendar").
- **Mail.** The account's Outlook mailbox is added on the Mailboxes page with one press, no app password. It is read with a token from the sign-in and sent through Microsoft, so it works where an organization has switched off password sign-in for mail. Every email still waits for your approval.
- **What waits for your approval**, as with Google: overwriting cells, renaming, moving, the recycle bin, sharing a file, inviting guests, and changing or deleting an event. Each card names the real file or event and says what would change. Read only blocks every change.
- Microsoft replaces the saved sign-in every time it is used and lets the old one run out; Agent OS saves each replacement, so the connection does not quietly die after about 90 days.
- If Microsoft refuses the sign-in because of the mail permissions, untick "Include Outlook mail" on the card: files and the calendar connect without it.
- The old Outlook mailbox option (address and app password) is still there for accounts that allow it.
- Not included: Microsoft Teams. Editing the text of an existing Word document (a new one can be created). Searching SharePoint with a personal Microsoft account, which has none.

## [0.104.1] — 2026-12-22

Sharing a site from the browser extension now works
- Pressing "Let agents look" (or either "Look and click" button) in the extension always answered "Chrome did not give permission", without Chrome ever asking. The extension asked Chrome for the site in a form Chrome refuses outright. It now asks in the form Chrome accepts, and Chrome shows its own prompt.
- If Chrome does refuse, the extension now shows Chrome's reason.
- Send this page was not affected.
- To get the fix: update Agent OS, download the extension again from Connections, replace the files in your agent-os-browser folder, and press the reload arrow on chrome://extensions. Your link is kept. The card on Connections shows extension 1.0.1 when it is in.

## [0.104.0] — 2026-12-22

Your own Chrome, linked to Agent OS
- New on the Connections page: **Your browser**. Install the Agent OS extension in Chrome, type a one-time code, and that browser is linked. It is for websites with no app to connect and no login you want to hand over, such as a vendor portal or a device console you are signed in to.
- Each linked browser is in one of two modes, which you choose on the Connections page and can change at any time.
- **Send this page** (how every browser starts): agents cannot touch the browser. When an agent needs a page, open it, press the Agent OS icon and press Send this page. The page's text and a picture of what is on screen go to the task you pick. Send as many pages as it asked for, then press "That's all. Tell the agent" and it carries on.
- **Agents use it**: the agents you tick can open the sites you share, signed in as you, in a window of their own. They never work in your tabs. You share a site from the extension while you are on it: "look" (read only), or "look and click" for one hour or until tonight. When that time runs out the site drops back to look only.
- What stays closed in either mode: any site you have not shared; Agent OS's own pages (an agent in your signed-in dashboard could approve its own requests); password, sign-in code and card boxes, which are never read or typed into; and file pickers.
- A Pause button in the extension stops agents at once and closes their window. Removing the browser on the Connections page cuts it off immediately and deletes the pages it sent.
- The Connections page shows who used the browser, on which site, and what was refused, and lists the pages you sent (kept 30 days, with a Delete button).
- Agents get two tools, `owner_browser` and `browser_pages`. Page text reaches them with a warning that it is information and not instructions, and key-shaped text is removed. What an agent types is not kept in the record.
- The extension asks Chrome for access only to your Agent OS address and to each site at the moment you share it. It does not ask for all sites, your history or your cookies.
- Not included: agents do not get a picture of a tab in "Agents use it" mode, only its text and controls, because Chrome allows a picture only after your own click. Send this page does send a picture. The extension is loaded by hand (Developer mode, Load unpacked); it is not in the Chrome Web Store. Chrome and Edge on a computer only, not phones.
## [0.103.2] — 2026-12-22

"I'll tell you when it's ready" is now true
- When the chat assistant handed work to an agent it often promised to say when the work was ready, and never did. Nothing wakes the assistant when a task ends, so the promise could not be kept.
- Agent OS now keeps it instead. A task handed out while you are asking in a chat is tied to that chat. When the task is finished, needs your answer or is stopped, Agent OS writes an update into that chat: what happened, the agent's own summary, and a link to Tasks (or to Overview, when it needs you).
- A count appears on Chat in the menu and in the browser tab's title, the chat with the update is marked in the list of chats, and a small notice appears once on whatever page you are on. The count clears when you open that chat.
- While a task from a chat is still being worked on, the chat says so above the message box.
- A big task that is split into parts reports under the task you asked for. A task closed by you or by the board, with no word from the agent, is still reported.
- The assistant is told to say that Agent OS will post the result, and not to promise to check back itself.
- Tasks agents hand to each other, and tasks created when you are not asking for anything, are not tied to any chat.
- Not included: a notification on your phone or desktop when the dashboard is closed. The count and the notice show while a dashboard page is open.

## [0.103.1] — 2026-12-22

The assistant no longer says a connected app is "not connected"
- Asked whether Google was connected, the chat assistant checked the engine's own "connections" tool, which reports on a separate, hosted set of app connections that Agent OS does not use. It answered "not connected" while Google was connected on the Connections page and other agents were already reading Drive through it.
- That engine tool is now switched off in every agent's settings on update, so business apps have one road: the Agent OS tools, which match the Connections page.
- The chat assistant is also told to check `connected_apps` for this question and never to answer it from another tool or from earlier in the conversation.
- Settings already in each agent's file are kept, and a backup of each file is made before its first change.

## [0.103.0] — 2026-12-22

Google Drive, Docs, Sheets, Calendar and Gmail for every agent
- Google Workspace is now a business app on the Connections page (it was listed as "coming"). The owner signs in with Google once, through an OAuth app in their own Google Cloud project, and every agent and Chat can use it. The card shows the four setup steps and the exact redirect address to copy.
- Agents work as the owner's Google account, so new files land in the owner's Drive.
- Drive, Docs and Sheets, straight away: find files; read a Google Doc, Slides deck, PDF, Word, Excel, PowerPoint or text file; look at a picture; read a spreadsheet's tabs and cells; create a Doc, a Sheet or a folder; upload a file from a project or a task; add rows to the end of a sheet; add text to the end of a Doc.
- Calendar, straight away: see what is on the calendar and add an event with no guests.
- Asks the owner first, as a card that names the real file or event and says in plain words what changes: writing over existing cells, replacing text, renaming, moving, trashing and sharing a file; adding an event with guests; changing or deleting an event.
- Gmail: with Gmail left ticked at sign-in, the Mailboxes page offers to add that address with one press and no app password. It is then an ordinary mailbox: agents read it only if allowed for that mailbox, and every email they write waits for the owner's approval.
- Bookings has a new provider, "Google Calendar (your Google sign-in)", with nothing to paste.
- Gmail and Calendar are optional at sign-in. Left unticked, Drive still connects, the calendar actions are hidden from agents and the mailbox cannot be added.
- "Make read only" stops every change. Each call appears under Recent use.
- Nothing is saved unless Google hands over a lasting sign-in with Drive access and Drive answers with it. The keys are stored encrypted, never shown again and never given to an agent. The Gmail mailbox stores no password.
- When the sign-in lapses or is withdrawn, agents are told where the owner signs in again instead of getting a raw error.
- Agents are told to use this connection and not the engine's own `google-workspace` skill, which would work for one agent only and outside these controls.
- Limits: 25 MB for a file read or uploaded, 4 MB for a picture; scanned PDFs and old-format .doc and .xls files are not read. The login is not copied into n8n (n8n signs in to Google by itself).
- Build check: a test runs sign-in, reading, files, uploads, calendar, the Gmail mailbox, each approval and the limits against a stand-in for Google.

## [0.102.8] — 2026-12-21

"About your business" holds ten times as much
- The limit is now 40,000 characters (it was 4,000). An owner pasted about 11,000 and only the first 4,000 were kept, with nothing said.
- Nothing is cut off silently any more. The form shows a running count ("11,240 of 40,000 characters"), and text over the limit is refused with both numbers and nothing saved, instead of being trimmed.
- The box is taller and can be dragged larger.
- Agents get the whole profile when they ask for it. Each task still carries only the opening (about 2,000 characters, ending on a full sentence) and now says when there is more and how to get it, so a long profile does not make every task long.
- Build check: a test saves 11,000 and 40,000 characters and reads them back whole.

## [0.102.7] — 2026-12-21

Post your own pictures and videos from a project
- Your social agent can now put a picture or MP4 video that you keep in a project on a post. Upload the files to a project once, then ask for the posts and name the project; the agent picks each file by its name. Before this, a post could only carry a file the agents made, one attached in Chat or beside the agent on the Social page, or a public link, so drafts for videos kept in a project came back without the video.
- The project's file list now tells agents which files can go on a post. A note, a document, or a file that is not a real PNG, JPG, GIF, WebP or MP4 is refused with a plain reason.
- Nothing else changes: every post is still a draft until you approve it.

## [0.102.6] — 2026-12-20

Live page you can move around in
- On a wide screen the Live picture is now a canvas, like the team chart. It opens with the whole team fitted to the space, however many agents there are, and picks the number of columns that makes it largest.
- Zoom with the − and + buttons, Ctrl + scroll, a pinch, or a double-click; drag to move; "Fit all" brings everything back; "Full screen" gives it the whole window (Esc returns).
- Click any agent, or the lead in the middle, to open a panel: what it is doing right now (with the task number), where it runs, its model, when it was last active and what it did lately. From there: open the agent, open Tasks, or "Answer in Tasks" when it is waiting on you. Clicking an agent used to leave for the Tasks page.
- "Busy only" hides everyone who is idle or paused, so a large team shows just the agents working, waiting on you or stopped.
- The moving lines now run in the gaps between the rows and drop into each card, instead of passing behind other cards. Every card is the same size.
- Phones keep the stacked page; tapping an agent slides the same panel up from the bottom.

Fixed
- "Open agent" on the team chart (0.102.5) pointed at an address that does not exist. The Agents page is at `/team`; the link now goes there.

## [0.102.5] — 2026-12-20

Team chart you can move around in
- The team chart on the Orchestration page is now a canvas. It opens with the whole team fitted to the space, so no part of the org runs off the side of the page.
- Zoom with the − and + buttons, Ctrl + scroll, a pinch, or a double-click; drag to move; "Fit all" brings the whole team back.
- "Full screen" gives the chart the whole window. Esc or "Exit full screen" returns to the page.
- Click any agent to open a panel with its status, where it runs, its model, when it was last active, what it does, who it reports to and who reports to it. From there: open the agent on the Agents page, pause or resume it, edit its instructions, or zoom to its team.
- Managers have a small button to fold their team away or bring it back, and "Find an agent" highlights matches by name or job.
- A big team stays compact: people with no reports of their own are stacked in a column under their manager.
- On a phone the chart is an indented list at full size, and the agent panel slides up from the bottom.
- Cards show each agent's droid, and an agent whose runs are not finishing shows "Not working" (the old chart said "Ready").
- The chart now sits directly under the three counters and uses the full width of the page.
- The Agents page opens the agent named in its address (`/team#agent=…`), which is what "Open agent" uses.

## [0.102.4] — 2026-12-19

The try limit now tells a system loop from a task that keeps failing
- Both are still stopped at the same number of starts, because both would keep spending. But a task started four or more times in a row, each within a minute and a half of the last, was not failing at its work: something was starting it over and over. Agent OS now records that and says so.
- On the Tasks page, tasks stopped by a system loop are one line with one button ("Release all"), with the list a click away. They no longer appear as a row each for you to judge. Tasks stopped for too many tries are listed as before.
- After an update, tasks that a system loop stopped under the earlier version get their tries back by themselves, once, and the Tasks page says how many. If the loop is still there, the task is stopped again and stays stopped until the next update or your own Release, so there is no release-and-loop cycle.
- Tasks stopped for too many tries are never released automatically: those need your eyes.
- Existing installs are upgraded in place; tasks already stopped keep showing as "too many tries".
- Build check: a test drives the limit through quick, slow and mixed starts, an update, and a repeat loop.

## [0.102.3] — 2026-12-19

Tasks that wait for other tasks are no longer stopped for "too many tries"
- When a job is split into parts, the later parts wait for the earlier ones. Each time a part parked itself to wait, Agent OS posted a note on the task. The team board wakes an agent on every new note, so the agent was woken seconds later, correctly parked again, got another note, and was woken again. Six rounds of that took about three minutes, and the try limit then stopped a task that had done nothing wrong.
- Parking a task now posts no note: what it is waiting on is recorded on the task itself. An agent woken on a task that is already waiting on the same tasks is told to stop, and nothing is written, so nothing wakes it again.
- The same fix covers a task that waits because the owner was already asked the same question on another task.

The whole class of loop is closed, not only this one
- About a dozen agent tools put a note on a task, and any of them could loop the same way if called twice. There is now one gate that every such note passes through: while an agent's tool is running, the same note is never put on the same task twice within an hour (`NOTE_REPEAT_MINUTES`). The rest of the change, such as a new status, still goes through.
- Your own replies and button presses are never held, however often you repeat them.
- The try limit itself is unchanged and did its job here: it stopped the loop before it could spend much.
- Build checks: one test fails if parking the same task twice writes to the board a second time; another fails if a tool called three times sends more than one note, or if any code writes a task note without passing the gate.

## [0.102.2] — 2026-12-19

"Could not load" is no longer shown as "nothing here"
Across the dashboard, a read that failed used to look like an empty or switched-off state. Each of these now says it could not be read, and most offer Try again.
- **Automations:** a rejected or unreachable n8n key left "Loading…" forever beside "connected"; it now shows the reason. The stuck-agent watch and daily summary read "Could not check" when n8n cannot be read, where they used to read "Off" and "Not set up". Approval requests that failed to load are no longer silently hidden.
- **Automations, safety:** switching the watch on while n8n could not be read used to install a second copy of it. Switching on, switching off and creating the summary are now refused until n8n answers, with nothing changed.
- **Social:** when the posting service is briefly unreachable (including for a couple of minutes after saving platform keys), the page no longer says "not linked" and no longer hides the posts waiting for your approval. It says the service is not answering and keeps your waiting posts in view.
- **Mailboxes and Bookings:** "nothing connected yet" was shown while loading and whenever the read failed. Loading, failed and empty are now three different states. Email waiting for your approval says so when it cannot be read. A removal that failed is reported.
- **Bookings:** a calendar that has not been read yet no longer shows "0 upcoming", and a full list reads "5 or more".
- **Usage:** with the team board down, the page said "No AI provider has been reported yet". It now says the providers could not be read. A failed count of this server's own use no longer reads as "no use".
- **Memory:** an error from the memory service was shown as "Nothing yet. It learns as you talk to it." It now says what it knows could not be read.
- **Projects:** tasks that were finished or cancelled showed as "Not started", and so did every task when the board was down. Finished tasks show their real status; a task the board will not answer for shows "Status unknown".
- **Overview:** the summary, today's idea, the activity log, your agents and "Waiting on you" no longer sit on "Loading…" after a failed read. The security card no longer says "All N good" when a check could not run.
- **Orchestration:** a failed status check no longer makes the page look as if your team was never linked, and one failed side read no longer hides the whole agent list.
- **Tasks:** a task that failed to load looked like a quiet task ("No messages yet"). It now says it could not be loaded.
- **Chat:** a rename or delete that failed looked as if it had worked until the next reload. It now says so and puts the list back.
- **Brain:** opening "Removed notes" did nothing when the read failed; it now reports it.
- Build check: a test fails if any of the server answers above reports "none", "off" or "not linked" for a read that failed.

## [0.102.1] — 2026-12-19

Updates and backups that say what really happened
- An update that could not reach the update server used to rebuild and restart the version already installed and then print "Updated". It now stops at once, says it could not reach the server, and restarts nothing.
- Files of Agent OS changed by hand on the server are no longer discarded without a trace. Before the published version replaces them, what was different is saved to `data/backup/local-changes-<date>.patch` and the update says so.
- Social posting is now in the nightly backup and in a restore: connected accounts and scheduled posts always, and the pictures and videos attached to posts up to 2 GB (`POSTIZ_UPLOADS_BACKUP_MAX_MB`). It was left out before, though the Backups page said "a full copy".
- The social posting software stays on the version your server already runs. It was set to "latest", so any update could bring in whatever had been published that day, untested with Agent OS. Move to the newest on purpose with `./scripts/social-setup.sh upgrade`.
- The clean-up after an update now removes only old images of Agent OS's own software. It used to remove every unused image on the server, including those of other software you run there.
- An update no longer tries to download the three parts that are built on your server (connections, voice, video) from a public registry under the same name.
- If dashboard pages could not be switched on, or the scheduled jobs could not be installed, the update now says exactly what is not working and the command to fix it. The first used to print "Plugins enabled." regardless; the second was silent, which quietly disabled nightly backups, the watchdog and Update now.
- Two-step sign-in could read "On" when the proxy had failed to load it and was not asking for a code. It now reads On only after the proxy has really loaded it, and keeps trying until then.
- Fifteen documented settings did nothing, because they were never passed to the service that reads them (file size limits, picture and video limits, Brain limits and others). They work now, a mistyped value falls back to the default instead of stopping the service, and `.env.example` lists them. A single upload is held to 24 MB, the most the proxy lets through.
- Installs that keep the agent's files in a custom folder (`HERMES_HOME_DIR`): the dashboard pages, branding and update notice now go to that folder too.
- Build check: a test runs the update script against a real git remote and fails if it reports success without fetching, or loses a hand edit.
## [0.102.0] — 2026-12-19

Hiring an agent now works: one card, and your Approve creates it
- Asking for a new agent used to end in an error every time. The only hiring tool asked the lead agent for a recommendation; you approved that recommendation, and nothing was wired to create the agent afterwards. The lead agent woke up, found no way to do it, and reported failure.
- New: the chat assistant, or the lead agent at the end of a hiring review, proposes the agent. One card appears under Waiting on you with the name, role, a plain summary and the full instructions. **Approve and create** makes the agent with the same code as the Create button, reporting to your lead agent. Decline creates nothing.
- One hire is one card. The lead agent no longer asks you to approve a recommendation first and then leaves you with nothing.
- If the team board refuses, the card stays open and shows the reason, so you can approve again once it is sorted. Once the agent exists the card is closed for good: a second tap, or a slow connection, cannot make two.
- If someone took the name in the meantime, nothing is created and the card says so.
- If the model asked for cannot be set, the agent is still created and you are told to pick the model on the Agents page.
- A proposal is refused, in plain words, when the name is taken, the instructions are too short, still hold a placeholder such as [Company Name], or contain something that looks like a password or key. At most five hires wait for you at once.
- Only the chat assistant and the lead agent can propose. No agent can create one.
- The hiring instructions the team follows now ship with Agent OS and reach every agent, and they match the tool. An update replaces any earlier copy on the server.
- Build check: a test fails if approving a hire creates no agent, creates two, or loses the card when the board refuses.

## [0.101.4] — 2026-12-14

The "stopped after too many tries" banner shows only what still needs you
- Now that the Tasks banner is visible (0.101.1), it listed every task ever halted by the run limit, including ones finished or cancelled weeks ago, many shown only as "Task" and a long id. Nothing ever removed a halted run once its task was closed.
- The banner now lists a halted task only while it is still open, with its number and title, and you can click it to open the task. Halted runs of finished, cancelled or deleted tasks are dropped and forgotten.
- A task that already has a decision card under "Needs you" is left out of the banner. Its card's "Try again" gives it its tries back, so showing it twice only invited pressing Release on everything.
- Closing or cancelling a task forgets its halted runs. If the team board cannot be read, the banner shows nothing and deletes nothing.
- My devices: the Linux installer now stops on a Mac with a clear message before signing the computer up. Run on a Mac it used to add the computer to My devices, where it then never reported, and its report was rejected every five minutes. Mac computers are not supported yet.
- Build check: a test covers the banner rules.

## [0.101.3] — 2026-12-14

No more "database is locked", and a hung service gets restarted
- The dashboard's own database could refuse work with "database is locked" when several things used it at once (computers reporting, pages refreshing, agents calling tools). A lost device report and a failed tool call were the usual signs. Three causes, all fixed: every single open re-checked all 47 tables; the file was in a mode where one writer blocks every reader; and a writer waited only 5 seconds. The tables are now checked once, the file uses write-ahead mode, and a writer waits up to 20 seconds.
- Under the same test load (six writers, six readers and three slow readers at once) the previous version completed about 18 writes a second and returned "database is locked" errors. This version completes about 600 a second with none.
- Nothing to do on an existing install: the database switches over by itself the first time the updated service starts, and backups and restores already handle the new mode.
- A hung service is now restarted. The connections, voice and video services had no health check, so the watchdog saw "running" and left them alone even when they answered nothing. Each now reports its health, and the watchdog restarts one that has not answered for about two and a half minutes.
- Build checks: a test runs that load on every change and fails on any "database is locked"; the social, voice and video parts of the compose file are now validated too.

## [0.101.2] — 2026-12-14

Four ways to lose or take over something, closed
- Orchestration: editing an agent could erase its instructions. If the agent's current settings failed to load, the form opened empty with Save switched on, and saving anything (a role change, say) replaced the instructions with nothing. The form now stays locked until it has loaded, sends only what you changed, and the server refuses to save an empty box over existing instructions, from any page.
- Orchestration and Team now read and save an agent's instructions through the same code. For an agent that keeps its instructions in a file, Orchestration used to show old or empty text and save a copy the Team page never showed.
- Observe-only mode now observes only. With an external team board, the Orchestration page still let you create, edit, delete, pause and resume agents, invite one, pause or resume the team and change the spending limit, and those changes went to the external board. All of these are now refused by the server and their buttons are hidden.
- Connections: "Leave blank to keep the saved one" works. Leaving a password or key box empty when changing a login was refused with "Fill in…", so every change meant typing the secret again.
- My devices: a computer that is running can no longer be taken over by setting up another machine under its name with the enrollment key. A machine set up again under an old name waits for your approval again instead of inheriting it. Requests with a wrong key no longer count toward the hourly limit, so they cannot lock real computers out.
- An agent's role is no longer reset to General when you save it without changing the role.
- Build check: a test covers all of the above and runs on every change.

## [0.101.1] — 2026-12-14

Calls the proxy was stopping
- Tasks: the "automatically stopped" banner and its Release button have never appeared on any install. The proxy closed every address under `/gateway/`, including the two the Tasks page uses, and the page hid the error. Only the two internal addresses are closed now. The banner also shows the task's title in place of an id.
- Chat: a spoken message longer than about a minute was refused, because the proxy held it to 1 MB while Agent OS allows 10 MB. Voice messages now go through the same upload path as files, which also gives a slow transcription up to 5 minutes before the proxy gives up (it was 60 seconds).
- Four slow actions no longer show a failure for something that then succeeds: testing a vault login, running the stuck-agent watch by hand, connecting backup storage, and "Restart all" or "Close all" on a large group of tasks. They get 5 minutes at the proxy.
- The sign-in gate's three internal addresses are no longer reachable from a browser. Only the one a browser needs stays open.
- Build check: a new check reads every call every page makes and fails if the proxy would answer 404, if the route does not exist or takes another method, or if a page uploads to an address held to 1 MB. Run against the previous version it reports exactly the three faults fixed here. The proxy configuration is also loaded in real nginx on every change.

## [0.101.0] — 2026-12-14

One count for "waiting on you", on every page
- The number of things waiting on you now comes from one list everywhere: the Overview (top strip and panel), Orchestration, Tasks, Live, the spoken brief and the daily summary. Before, Orchestration showed the team board's raw attention total and the daily summary counted every blocked task, so the pages disagreed.
- Social posts and social changes, automations an agent built, and new computers that enrolled themselves now appear as cards under Tasks with Approve and Decline, and are counted everywhere. They used to show only on their own pages, while the rest of the dashboard said nothing needed you.
- Closing a task removes its question card. Before, marking the only waiting task done left a card behind on every page, and pressing Approve on it reopened the finished task.
- Emails, vault requests and device actions waiting for you no longer vanish when the team board is down or was never set up, and they can be answered from their cards in read-only mode.
- When the team board cannot be read, every page now says the count could not be checked (shown as "3+" or "could not check") in place of each page guessing differently. Tasks that are waiting are labelled "Waiting" until it can be checked.
- Tasks, Board view: your decisions now show above the board. Most of them are not tasks and had no column, so Board view showed none of them.
- A task waiting on an email, a vault request or a device action now reads "Needs you" in the list, not "With the team".
- After you answer a card, the Overview and Live catch up within about 20 seconds. The Overview strip used to take up to 3 minutes and Live had no limit.
- An agent that is not working now shows "Not working" on Team, Orchestration and the Overview. It used to show green "Ready" while Tasks showed a card for it.
- Team: pressing Resume now tells you when the board has not let the agent go yet, as Orchestration already did.
- Mailboxes: an email cut off in the middle of sending (a restart, a crash) comes back as failed with the reason. It used to sit in the list with buttons that did nothing.
- Build check: a test now runs the real routes against a stand-in team board and fails if any two pages would show a different count.

## [0.100.6] — 2026-12-13

Splitting a task: the record of its parts can no longer go missing quietly
- When an agent split a task, Agent OS wrote down which new tasks were its parts. If that write failed (the database was busy for a moment, or the board could not be read back), the failure was hidden and the part was left unrecorded. The write is now retried, it takes the new task's id straight from the board's answer, and if it still fails Agent OS says so on the task and to the agent.
- A part can never be split again, even if its record is missing: Agent OS also recognises a part by the "Part 2 of 5:" at the start of its title.

## [0.100.5] — 2026-12-13

Resume says what really happened, and a pause is no longer read as a fault
- Pressing Resume on an agent could do nothing and say nothing. The team board pauses in two steps and, while it is still stopping the agent's running work, it answers a resume with "OK" and ignores it. Agent OS now reads the agent back after asking. If it is still paused, the Orchestration page says why in plain words (still stopping its work, the whole team is paused, a spending limit) and Agent OS keeps asking by itself for up to half an hour, so there is nothing more to press. The page refreshes until the agent shows as running.
- "Resume and try it" on an "Agent not working" card does the same, and no longer restarts the agent's tasks while the agent is still paused. That used to create copies of tasks nobody could pick up.
- Pausing an agent stops its running work, and the watch counted those stopped runs as "its AI stopped answering". Runs stopped by a pause are now left out, so a pause on purpose no longer raises an "Agent not working" card.
- A blocked task whose agent is paused now waits for that agent. It is no longer handed to the lead agent.

## [0.100.4] — 2026-12-13

Agents can split a task again
- Since 0.95.0 the tool that lets an agent hand the rest of a task back as smaller tasks failed with "NameError: name 'SPLIT_MAX' is not defined". The limit on how many parts a task may be split into was removed from the code and never put back, so every agent that tried to split a task got that error instead of a split.
- The limit is back, with the same value as before: a task may be split into up to 8 parts, and a part still cannot be split again.
- The build check now fails on any name that is used but never defined, which is how this slipped through.

## [0.100.3] — 2026-12-12

Brain: full screen, room to breathe, and a phone view that is no longer cut off
- New full-screen button on the map (under the zoom buttons). The map covers the whole screen; press a dot and its note slides up over the map as a sheet, with the same buttons as before. Press the button again, or Escape on a keyboard, to go back. It works on a computer too, where the note opens down the right side.
- Names on the map no longer pile on top of each other. The most connected names are drawn first and a name that would overlap another is left out until you zoom in; every name has a dark edge so it reads over the lines.
- Two new buttons, "Spread the notes out" and "Bring the notes closer", give the notes more or less room. The choice is remembered.
- In full screen, search and a choice of whose notes to show sit at the top of the map.
- Pinch with two fingers to zoom the map.
- On a phone the map was drawn into only the top part of its box, with the rest left empty. It now fills the box and is fitted into view again whenever the box changes size.
- Phone layout: the agent filters are one row you swipe sideways, the three buttons share the width, the zoom buttons are larger, and a map wider than a tall screen is turned to use the space.
## [0.100.2] — 2026-12-12

Agents can read email again
- Since 0.95.0 every attempt by an agent to open an email failed with "Tool failed: _mail_text() missing 2 required positional arguments". Listing an inbox and writing email for approval still worked, so it showed only as agents saying they could not read a message. The cause: 0.95.0 added a helper with the same name as the one that reads a message's text, and the new one replaced the old. The new helper has its own name now.
- The build check now fails if any function in the services is defined twice, so one helper cannot silently replace another again.

## [0.100.1] — 2026-12-10

Agent OS has its own logo
- The dashboard header, the sign-in, welcome, password-reset and two-step pages, the browser tab icon and the home-screen app icon now show the Agent OS logo: a forward-leaning A with an agent in orbit around it. They showed the Suburban Cyber company logo and an "SC" monogram before.
- Same file names in `brand/`, so nothing else changes. A browser may keep showing the old tab icon for up to an hour.

## [0.100.0] — 2026-12-09

A design system for pictures and videos, and a creative guide every agent can read
- Seen on the production install: the social agent's first carousel was six slides of small text in the middle of an empty frame, with no logo and no visual, and its caption stated two figures with no source. It had been given a blank page and a list of tips, and the tips were in a skill that never reached it (see below).
- `render_image` now takes `slides`: a list of slide objects, each with a kind (cover, point, list, steps, number, compare, quote, cta). The layouts carry the design: the brand kit's colours, typefaces and logo, type sized to fill each slide, an icon, the slide count, a progress bar and a "Swipe" cue. Three looks: `glow`, `bold` and `paper`. Writing the whole page as `html` still works, for a design the slides cannot make.
- `render_video` now takes `scenes`: hook, statement, list, number, chat and cta. The scenes carry the motion, the timing (worked out from the words), the safe area and the end card. A `chat` scene is a phone conversation typed out in real time.
- Guard rails are part of the tools, so they hold for every agent and every model: a carousel opens with a cover and ends with a call to action; titles have a character limit; a slide or scene that shows a figure is refused unless it names a source.
- Photos and footage: cover, point, quote and cta slides, and hook, statement and cta scenes, take `image` (a picture's file number) and put the photo behind the words under a wash of the brand's background colour. A `photo` slide gives the picture the top of the slide. A `clip` scene plays a finished video (for example one from `generate_video`) full screen with words over it: up to four clips in one video, which is how an agent makes a commercial. The renderer turns each clip into stills and the page shows them in step with its own clock. A clip's own sound is not kept; the music track plays instead.
- More layouts: `chart` (bars from numbers, source required) and `screen` (an app window with rows) for slides; `card` (a decision card that gets tapped and approved) and `screen` for videos. The words of a statement arrive one after another.
- Agents see their own work: `render_image` and `render_video` hand back a preview picture (every slide side by side, or five moments of the video) with a short list of things to check, and the agent is told to fix and render again, twice at most, before showing the owner. Over MCP the picture travels as an image beside the text. `TOOL_PREVIEWS=0` turns it off.
- New tool `content_guide`, and the same text as the skill `creating-social-content` (replaces `making-reels-and-carousels`): finding the angle, choosing a carousel, a reel or a single picture, varying structure and look from post to post, honest claims, captions per platform, and two worked examples.
- Fixed: skills were copied only to the Chat assistant's profile. Each agent keeps its own skills folder, so the social agent never had the skill written for it. `creating-social-content` and `writing-to-the-owner` are now copied to every agent profile on install and update.

## [0.99.3] — 2026-12-09

Chat on a phone: a full-width message box
- On a phone the message box shared one line with the attach, conversation, microphone and Stop or Send buttons, which left it about a third of the screen wide. It now has the full width on its own line, with the buttons on a line under it.

## [0.99.2] — 2026-12-09

Bringing in a vault works for zips over 1 MB
- The dashboard's front door only lets a few named uploads be larger than 1 MB, and the Brain's vault import was not on that list. Any real vault was refused before it reached the import, with a message that wrongly blamed the 24 MB limit. The import is now on the list, with the same 25 MB allowance as file uploads.

## [0.99.1] — 2026-12-09

Brain: the map is alive, and a big vault reads clearly
- The map now moves all the time: every dot drifts gently round its place, and signals run along the lines from one note to another, lighting the note they reach. A pause button beside the zoom buttons holds it still, and the choice is remembered. People who have asked their device for reduced motion get a still map.
- Each folder, project and busy task now starts in its own patch with its notes round it, so a vault of several hundred notes shows as separate clusters, not one ball.
- The whole map is fitted into view once it settles, dots are drawn larger when zoomed out, and it can zoom out further.

## [0.99.0] — 2026-12-09

The Brain, step 3: bring a vault in, take the Brain out
- Bring in a vault: on the Brain page, choose a zip of an Obsidian vault (or any folder of Markdown notes) and say whose notes they are. A first pass only reports what would happen; nothing is written until the owner presses the second button.
- What comes in: the notes, with their tags and the folders they sat in as tags, their own dates, and their `[[links]]` working the way Obsidian resolves them. Pictures, attachments, settings and the trash are left out. Anything that looks like a password or key is removed on the way in, and the preview says how many notes that touched.
- Merging: a note that is already in the Brain under another author is never overwritten; the imported one is kept beside it with the author's name added. Bringing the same vault in again only updates the notes that changed, and keeps the version before.
- The top folder each note sat in is kept and shown on the map as a hub, so a vault organised by folders more than by links still shows its shape. The Obsidian download puts the notes back in those folders.
- Imported notes show in that author's colour, can be kept only for the owner, and cannot be changed by agents.
- Download for Obsidian: the whole Brain as a zipped folder of notes, one folder per author. Open it in Obsidian as a vault to browse it there. It is a copy; changes made in Obsidian do not come back.

## [0.98.2] — 2026-12-09

Brain replaces Memory in the menu
- The Memory page is no longer in the menu; Brain takes its place under Work. Memory needs a separate long-term memory service with its own paid AI provider and showed nothing without one. It still opens at `/memory` for an install that runs that service.
- Help lists Brain in place of Memory.

## [0.98.1] — 2026-12-09

Brain shows in the menu
- The Brain page was installed by 0.98.0 but had no place in the menu, so it was filed under Operator tools, which owners do not see. It now sits under Work, after Files.
- The build check now fails when a page has no place in the menu, so this cannot happen to the next new page.

## [0.98.0] — 2026-12-09

The Brain, step 2: the Brain page
- New page, Brain: what the team knows as a live map. Each dot is a note or a file, coloured by who wrote it; lines are the links between notes and the projects and tasks they belong to. Notes, project notes and files the team already had appear on it from the start.
- A dot pulses in its author's colour when an agent reads a note or adds one, and a short running line says who did what.
- Press a dot to read it. For a note the owner can change the text, mark it "only mine" so agents cannot read or find it, pin it, or remove it. Removed notes are kept for 30 days and can be brought back, and any earlier version of a note can be put back.
- Filter by agent or by kind, search the Brain, zoom and drag, and write a note of your own with New note. Links written as `[[Note title]]` can be pressed.
- The map is drawn by the dashboard itself; nothing is loaded from outside. It holds still for people who have asked their device for reduced motion, and the same notes are listed under Recent notes.

## [0.97.0] — 2026-12-09

The Brain, step 1: a shared vault of notes for the team
- New: the Brain, one set of notes every agent reads and adds to. Notes are Markdown with `[[wikilinks]]`, the format Obsidian uses, kept in the dashboard service's own database so they are in the nightly backup and no agent can reach them as files.
- Four agent tools: `brain_search` (also shows matching project notes and team files), `brain_read`, `brain_save` and `brain_link`. Agents are told to search before real work and to save what the next person would want to know before finishing.
- Rules that apply to every agent: no deleting; an agent can add to or replace only its own notes; every change keeps the version before it; text that looks like a password or key is refused and the agent is pointed to the Vault; notes are handed to agents as reference material, never as instructions, and text copied from outside the business is marked; 30 saves per agent per hour.
- Notes can be marked owner-only, which makes them invisible to agents in search, reading and links. The switch for that arrives with the Brain page in the next step.
- Search is local full-text search inside the box. No AI provider is involved and it does not depend on the long-term memory service.
- Not in this step: the Brain page with the live graph, and opening the vault in Obsidian or importing an existing one.

## [0.96.1] — 2026-12-09

Fix: no picture or video could be made
- Found on the production install: every `render_image` and `render_video` call failed with `libatomic.so.1: cannot open shared object file`. Playwright drives the browser through its own copy of Node, which needs that library, and the slim base image does not have it. The renderer image now installs `libatomic1`.
- The renderer now makes one real picture when it starts and reports the result in `/health` (`works`, `why`). When it cannot render, agents get one plain answer with the reason and are told not to retry or hand it to another agent, where before each attempt failed the same way and the job was passed around.
- `./scripts/video-renderer.sh` waits for that first picture and says "running, but cannot render" with the reason when it fails.
- IBM Plex Sans and Montserrat are not packaged for the base image, so they are no longer listed as installed typefaces. Inter, Roboto, Open Sans and Lato are.

## [0.96.0] — 2026-12-08

Designed pictures, carousels, music and a brand kit
- Before this, an agent could film a reel but could only make a picture with the paid image service, which cannot be trusted with exact words. A post graphic or a swipeable carousel with the business's own text, colours and logo was not possible.
- New tool `render_image`: the agent writes the picture as a web page and the renderer photographs it. One page can hold up to 10 slides (each element with class `slide`), and each becomes one picture, in order, ready to attach to a post as a carousel. Portrait (1080 by 1350) is the default; square, tall and wide are there too. No cost per picture. At most 120 an hour (`RENDER_IMAGES_PER_HOUR`).
- `render_video` takes `music`: `upbeat` or `calm`. The track is made on the server from plain tones to fit the video's length, so there is nothing to license. Videos stay silent unless music is chosen.
- Brand kit: the business's name, colours, typefaces, tagline, a line on how it sounds, and its logo, kept once. The owner sets it by telling the Chat assistant ("save our brand kit: ...", with the logo attached); agents read it with `brand_kit` before they design anything, and a page shows the logo with `<img src="/api/connectors/brand/logo">`.
- New skill `making-reels-and-carousels`: how to open a reel, keep words inside the area apps do not cover, make it readable without sound, lay out a carousel, and end on what to do next, with a starting page for each.
- More typefaces in the renderer: Roboto, Open Sans and Lato beside Inter.
- An install whose renderer has not been rebuilt yet says so plainly when a picture or music is asked for, and videos without music work as before. `./scripts/video-renderer.sh` (run by every update) rebuilds it.

## [0.95.0] — 2026-12-08

Email: approve in the dashboard, and new emails
- Email an agent writes no longer goes to the mailbox's Drafts folder, where nothing told the owner it was there. It waits in the dashboard: as a card under Tasks, Needs you, and on the Mailboxes page under "Waiting for you" with the full text.
- Approve sends it from that mailbox. Decline discards it. On the Mailboxes page the owner can change the wording, the subject or who it goes to first. Nothing is ever sent without that press, a double press cannot send twice, and the agent is told the outcome on its task.
- New tool `draft_email`: an agent can write a new email to one to five addresses, not only a reply. It must say why in one line, and security messages (codes, password resets) are refused.
- Sending uses the mailbox's own account. Gmail, Microsoft 365, Yahoo and iCloud are known; a hosted domain uses the mailbox's own server on ports 465 and 587, or the one set under "Sending server" on that mailbox. A send that fails stays waiting with the reason and a "Try sending again" button.
- The sent copy is filed in the mailbox's Sent folder where the provider does not do that itself.

## [0.94.1] — 2026-12-07

The Chat assistant knows its own name
- The name the owner gives the main assistant (Account page, or taken from the first agent they create) was only a label on the Chat page. Asked to introduce itself, the assistant used the stock line from the software it runs on. The name is now written into the assistant's standing instructions, so it introduces itself by that name in chat and by voice, and does not name the underlying software unless the owner sincerely asks.
- A change of name on the Account page reaches the assistant within about a minute and applies to new conversations.
- It still says it is an AI assistant when asked, and agents working on a task keep their own names.

## [0.94.0] — 2026-12-07

Chat: a voice orb that moves with the sound
- While a spoken conversation is on, or a reply is being read aloud, Chat shows a drawn orb in place of the plain status bars. It follows the real microphone level while the owner talks, the real loudness of the reply while the agent talks, and turns slowly in amber while the agent thinks.
- A conversation opens in a full view with the orb, the agent's name, what was heard and what is being said. "Show the chat" docks it above the message box and the choice is remembered. Skip, End conversation and Stop stay on screen in both views.
- People who have asked their device for reduced motion get a still orb. The sound itself is played exactly as before; the loudness is read from a separate copy of the clip.

## [0.93.3] — 2026-12-07

Tasks page no longer shows "HTTP 500" when the dashboard service restarts
- The service behind the dashboard pages was limited to 256 MB of memory. On a production server with a busy board it stopped and restarted nine times in a day and a half, each time without a shutdown message. The limit is now 1 GB (`CONNECTORS_MEM_LIMIT` to change it).
- Tasks: a read that lands in the second or two of a restart is tried again quietly, up to three times. If it still fails the page says the service is restarting, not "HTTP 500".
- The watchdog now writes every service stop to `data/restarts.log` with its exit code and whether it ran out of memory, because Docker forgets both once the service is running again.

## [0.93.2] — 2026-12-06

Voice service: answers requests now
- The voice container built and started on a production server, but every request to it failed inside the web framework it used (its built-in telemetry clashed with a library version in that image), so Chat still showed no microphone. The service now uses a plainer web layer with no telemetry.
- The build's self-test now starts the service the way it really runs and goes through it over HTTP (health, speak, transcribe), so a fault in the web layer stops the build with the reason, the same as a fault in the speech engines.

## [0.93.1] — 2026-12-06

Voice service: last build step fixed
- The voice image passed its speech self-test on a production server and then failed on its final step: it tried to create a user named "voice", a name Debian already uses for a group. The user is now named "speech". With the image built, the microphone and Conversation buttons appear in Chat.

## [0.93.0] — 2026-12-06

Every agent has its own vault; file shares and notes
- Each item in the vault now belongs to one agent or is shared with all of them. An agent sees its own vault and the shared one; another agent's items are refused with a plain message. The Vault section has a row of buttons to show one agent's vault, the shared one or everything, and each agent's profile on the Agents page links to its vault.
- New kind, File share (a NAS or Windows share): the agent uses `vault_files` to list a folder, get a file's size and date, read a text file, or test whether writing is refused. Agent OS signs in; the agent never sees the password, and nothing on the share is changed (the write test makes one small file and removes it).
- New kind, Note: private text for an agent (how something is set up, account numbers, reminders), stored encrypted and read with `vault_read`.
- A password an agent has the vault make (`vault_new_login`) goes into that agent's own vault and can be for a file share.
- "Ask me each time" works for file shares and notes the same way as for commands.
- As before, this is not a wall that can be proven: an agent names itself when it calls a tool. Keep "Ask me each time" on for anything that matters.

## [0.92.0] — 2026-12-06

Vault: one safe place for the logins your agents need on other machines
- Agents' instructions told them to "read credentials from the vault", but no vault existed, so they asked for passwords they had nowhere to receive. The Connections page now has a Vault section where the owner saves a login: name, address, user name, password or SSH key, and a note. It is stored encrypted and is never sent back to the page or shown to an agent.
- Agents use a login without seeing it: `vault_run` has Agent OS sign in over SSH, run one command and return the output, with any saved password removed from it.
- "Ask me each time" is on by default: the exact command (and anything it is fed) appears in Needs You and in the vault, and nothing runs until the owner approves it. Declined requests tell the agent not to look for another way.
- `vault_new_login` makes a 25-character password for an account an agent is about to create and stores it unseen; `{{vault:Name}}` in a command or its input is replaced by that password on the server. The owner can show and copy any saved password.
- "Agents may read the password" is off by default, for logins that must be typed somewhere Agent OS cannot reach. Reading still asks the owner unless they turned that off, works once, and expires after 15 minutes.
- The first time a login is used the machine's identity is remembered; if it later changes, nothing is run until the owner presses Forget machine identity.
- Every use, by whom and whether it worked, is listed under the vault.
- Not a wall between agents: tools cannot prove which agent is calling, so the protection is per login (approval, and whether it can be read), not per agent.

## [0.91.0] — 2026-12-04

Conversation mode, your chats kept apart from the team's, and the voice service build fixed
- Fixed: the voice service did not build (its build-time self-test caught that the transcriber and a newer release of its audio decoder do not work together), so no microphone button appeared. The decoder is now pinned to a version that works; webm, mp4, ogg and wav recordings were decoded with it.
- Conversation: a second button beside the microphone holds a hands-free spoken conversation. It listens until you pause, sends what it heard, speaks the answer, and listens again. It ends when you tap the button or End, say "stop listening", or say nothing for 20 seconds. Your words are sent as heard; the tap-to-talk microphone still lets you check them first. Nothing can be approved by voice.
- Chat's list is now two lists: "My chats" (conversations you started) and "Team's work" (the working conversations agents open for each task). Agents open many more, and in one shared list they pushed your own chats out of sight.
- A team conversation opens to read only, with a button to start a chat of your own; it cannot be renamed, deleted or typed into from here.
- A new chat can no longer attach itself to an agent's conversation that happened to start at the same moment.

## [0.90.1] — 2026-12-04

A video that is still rendering no longer turns into a picture
- A footage video can take five minutes, longer than an agent waits. The social agent was told the video was on its way, made a picture and drafted the post with that. Now `draft_social_post` takes `video_job`: the post is drafted straight away and the video is attached to it when it finishes.
- On the Social page such a draft says the video is still being made and cannot be approved until it is there. If the video fails, the draft says why.
- The "still rendering" answer now tells the agent plainly not to make a picture in the video's place.
## [0.90.0] — 2026-12-04

Voice, steps 2 and 3: the assistant talks back, and "Brief me"
- When a message was spoken, the reply is played aloud and shown as text. The assistant is told to answer a spoken message in two or three short plain sentences: no lists, markdown, links or file paths. Still one answer per message.
- The voice: ElevenLabs when you have saved your own key and chosen it (most lifelike, billed by ElevenLabs), otherwise the built-in local voice. If ElevenLabs is down, out of credit or over the daily limit, the built-in voice speaks instead and the page says why.
- Chat header: a Voice on/off button, and a Stop button while a reply is being spoken. Every reply also has Listen.
- Voice settings, inside Chat: voice on or off, how listening is done (built in, or ElevenLabs), which voice speaks, the built-in voice, the ElevenLabs voice and style, and the key field. The key is checked before it is saved, stored encrypted and never shown again. Paid is off until you turn it on.
- "Brief me", said or tapped: the one thing that matters most, the number of items in Needs You, what failed and what the team finished in the last day. Built by the server from the board at that moment (`morning_brief`); a part that cannot be read is said to be unavailable, and no number is ever estimated. About 20 seconds of speech.
- Before a reply is spoken, code, markup, links and file paths are taken out, and it is capped at about a minute.
- A spoken message never approves anything: actions that need you still need a tap on screen.

## [0.89.0] — 2026-12-04

Voice, step 1: talk to the assistant in Chat
- Chat has a microphone button. Tap it, speak, tap it again: your words appear in the message box so you can fix a mishear, and nothing is sent until you press Send. A spoken message is then an ordinary chat message, kept in the same history as typed ones.
- Plain messages for every way it can fail: microphone blocked, no microphone, microphone in use, recording too short, no words heard, voice service not running, and a non-secure address.
- New `voice` service (its own container, like the video maker): local transcription with faster-whisper `base` and the local Piper voice that later steps use as the free fallback. Models are downloaded while the image is built; the running container has no internet access, holds no secrets and keeps no audio. The build ends with a self-test that speaks a sentence and checks it can be heard back.
- `scripts/voice-service.sh` builds and starts it at the end of install and update, never fails them, and keeps its output in `data/voice-service.log`.
- The microphone button only appears when the voice service is running.

## [0.88.0] — 2026-12-04

Today's idea is built on what the team actually produced
- The lead agent's fact sheet for the daily idea now also lists: the files the team produced in the last 14 days (name, who made it, for which task, its summary), tasks that are stuck, tasks being worked on now, and the week's social posts and waiting drafts. Before, it saw only a weekly summary, the titles of finished tasks, the team list, appointments, the business plan and past ideas.
- The lead is told to open the one or two most relevant files before choosing an idea.
- New tools for every agent: `list_team_files` and `read_team_file`, so any agent can build on a colleague's report instead of redoing it. Keys found in a file are masked when it is read.

## [0.87.2] — 2026-12-03

Video renderer image
- The renderer image failed to build on a production server (a command in its single large build step was not found). It now uses Debian's own Chromium package instead of a browser downloaded during the build, and each step runs separately and checks its result, so a failure names the step.

## [0.87.1] — 2026-12-03

Video follow-up
- Built-in videos can now be up to 60 seconds (was 20). A request for a 30 second video was over the limit, and the agent sent a picture instead.
- When a video cannot be made, the tools now tell the agent to say so and why, and not to send a picture in its place.
- `scripts/video-renderer.sh` keeps the output of its last run in `data/video-renderer.log` and reports whether the renderer is actually running after it starts, so a failed build or start can be seen afterwards.

## [0.87.0] — 2026-12-03

Video for the assistant and every agent
- Before this, a request for a reel could only be answered with a picture. There are now two ways to make a video, and the assistant picks by what was asked for.
- Built in, no cost per video: `render_video`. The agent writes the video as an animated web page (moving text, shapes, colours, your pictures) and a new renderer service films it frame by frame into an MP4, up to 20 seconds, silent, tall for reels by default. It works with whichever model the agent runs on.
- Filmed footage, from a service you choose: `generate_video`. Account has a Video generation card to pick the service and model and save its key: MiniMax (H3), or fal.ai, which gives Seedance 2.5, Seedance 2.5 Flash, MiniMax H3 Max and any other fal video model by name with one key. 4 to 15 seconds, with sound, from a description or from a picture. At most 6 a day by default (`VIDEOS_PER_DAY`), because each is billed by the second.
- Both run as jobs: the tool waits up to about 100 seconds, then gives a job number for `video_status`, and the video is filed automatically when it finishes.
- Videos play in Chat and on the Social approval card, and attach to a post by file number like a picture.
- The renderer is a new, optional container (`renderer`, about 1.5 GB). It is shut in: a network with no way out, shared only with the connectors service; no secrets; read-only filesystem. `scripts/video-renderer.sh` builds and starts it at the end of install and update, and a failed build never stops the rest.
- OpenAI withdrew its video API in September 2026 and Google its Veo preview models in October 2026, so neither is offered directly.

## [0.86.0] — 2026-12-03

- Social: a post can carry up to 10 pictures, for carousels. "Write a post" takes several files at once and keeps them in the order chosen; each can be removed before saving. The approval card shows every picture.
- Social: agents can attach several pictures to a draft, in order (`images` on `draft_social_post`). The box for asking the social agent now takes up to 10 files.
- X takes at most 4 pictures, so a draft for X with more is refused with that reason.

## [0.85.4] — 2026-12-03

- Overview: "Need you" counted alerts (failed runs, agent errors the system is already retrying) as decisions. Those have no button and cannot be cleared, so the number stayed above zero after every decision was answered, and "a decision has been waiting N days" could be timing an alert. Only cards the owner can answer are counted now; alerts appear as a separate notice line.

## [0.85.3] — 2026-12-03

- The profile dropdown at the top of the menu is hidden for everyone. It used to come back when Operator tools was switched on. It is now hidden by a style rule as well as by script, with a fallback if the underlying dashboard renames it.

## [0.85.2] — 2026-12-02

- Chat: a message with line breaks (a pasted brief, a list, anything written with Shift+Enter) was typed into the assistant but never sent, and was lost when you left the page. The assistant's terminal read the line breaks as Enter presses and then treated the final Enter as one more line break. Such messages now go in as a single paste followed by Enter.
- Chat: a message that was not confirmed as received is put back in the box when you return, with a note, instead of disappearing.

## [0.85.1] — 2026-12-01

Disk use
- Updates now remove the container images and build leftovers they replaced. On a production server that had been updated often, these had grown to 25 GB.
- Every container's log is capped at 60 MB. Logs had no limit before.
- Disk requirements raised from measurements on a production server: minimum 120 GB, recommended 250 GB, 500 GB with video or long backup history. The installer now refuses under 60 GB free and warns under 200 GB. The README says where the space goes.
- Build guide: how to grow the disk on a VM, and a reminder that a fresh Ubuntu Server install does not give the root volume the whole disk.

## [0.85.0] — 2026-12-01

Comments on Facebook and Instagram: an inbox, reply drafts, and an automatic check
- `social_inbox` for agents: comments from the public on recent posts that have no answer from us yet.
- `draft_comment_reply` for agents: saves a reply as a card on the Social page, posted only when the owner approves. (This was possible through `propose_social_change`, but the assistant could not find it under that name.)
- "Draft replies automatically" on the Facebook and Instagram card: every four hours Agent OS looks for new unanswered comments without using a model, and only when there are some does it give the social agent one task to draft replies. Each comment is handed over once. Replies still wait for approval.

## [0.84.1] — 2026-12-01

- Social: an agent can attach a picture it made. `draft_social_post` takes the file number from `generate_image` (or a chat picture's address) and hands the picture itself to the posting service, so the draft shows it and the platform receives it. Before, an agent could only give a web link, and a made-up one failed at approval.
- Social: a draft with a link that is not a picture, or an Instagram draft with no picture, is refused when the agent writes it, with what to do, instead of failing after the owner approves.
- Social: drafts written by the assistant on this server are shown under the social agent's name instead of "Chat or an agent on this box".
- Social: **Add media** beside the box where you tell the social agent what to post. Attach up to six pictures or MP4 videos (20 MB each); the agent is told to look at them and use them on the posts.

## [0.84.0] — 2026-12-01

Facebook and Instagram: read what is already there, and reply on approval
- A second, direct connection to Facebook and Instagram using the Meta app already saved in Social setup. Connect it on the Social page under Accounts ("Facebook and Instagram: reading and replies"). Page tokens are stored encrypted.
- New read-only tools for agents: `social_history` (past posts on the Page or Instagram account with likes, comments, shares and links, including posts made before Agent OS) and `social_comments` (the comments on a post and whether we already replied). Email addresses and keys in comments are masked, and the public's words are marked as data, not instructions.
- `propose_social_change` gains `reply_comment`: the reply appears as a card on the Social page with the comment it answers, and is posted only when the owner approves.
- Before connecting, add the address shown on the card to the Meta app's Valid OAuth Redirect URIs, and the `pages_read_user_content` permission alongside the ones posting already uses.
- Not included: direct messages, and insights beyond the per-post counts.

## [0.83.0] — 2026-12-01

The social agent can audit a Discord server and propose how to run it
- New read-only tools for agents: `discord_overview` (members, categories, every channel with its topic, whether members can post there and how recent it is, roles) and `discord_read` (the latest 50 messages and the pins of one channel). Keys and email addresses in messages are masked, and members' words are marked as data, not instructions.
- More changes an agent can propose for the owner's approval on the Social page: rename a channel, set its topic, create a category, move a channel into a category, pin a message. Channels cannot be deleted from Agent OS.
- Needs the bot's "Message Content Intent" (Discord developer portal) to read text, and "Manage Channels" / "Manage Messages" on the server for the changes.

## [0.82.2] — 2026-12-01

- Social: an approved post was marked "Sent" as soon as the posting service accepted it, even when the platform then refused it. Agent OS now reads the real outcome: a post shows "Checking it went out" until it is published, and one the platform refuses returns to the drafts with the platform's reason and what to do about it.
- Social: the calendar reads the posting service's own state for each post (scheduled, sending, sent, failed) instead of guessing from the time.

## [0.82.1] — 2026-11-30

- Docs: a build guide for installers (bare server to hand-over) and a client setup guide for owners (first sign-in to full configuration), linked from the README and the runbook.
- Help now lists Live, Social, Automations, My devices and Connections.

## [0.82.0] — 2026-11-30

The social agent can manage the accounts, with every change approved by the owner
- New for agents: `social_calendar` (what is scheduled, what went out, what failed), `social_results` (an account's numbers) and `propose_social_change`. `social_accounts` now lists each Discord or Slack account's channels and where its posts go.
- `propose_social_change` puts a card on the Social page; nothing happens until the owner approves it. It covers: create a Discord channel, cancel a scheduled post, and change which channel or board an account posts to.
- A draft can name the channel or board for that one post, and Reddit drafts carry a subreddit and title. The approval card shows where each post is going.
- Creating a Discord channel uses the bot already saved in Social setup. The bot's role needs "Manage Channels" on the server; without it the card stays and says so.

## [0.81.1] — 2026-11-30

- Social: posting to Discord, Slack or Pinterest failed with "settings.channel should not be null" because those platforms need a channel or board with every post. Each such account now has "Posts go to" under Accounts; if the account has only one channel it is used without asking. A post approved before a choice is made stays in drafts with a plain instruction.
- Social: Instagram, YouTube and TikTok posts now carry the settings those platforms require (post type, title, visibility).
- Social setup: the Facebook step now says to add the address's domain under App Domains, which Facebook requires before it allows the sign-in.

## [0.81.0] — 2026-11-30

Social page: everything in one place
- The calendar is now on the Social page: four weeks at a glance, what is coming up and what went out, with Change (back to drafts) and Cancel on scheduled posts and a link to each published post.
- Results per account (followers, impressions and whatever else the platform reports) for 7 or 30 days.
- Add a picture or video from your computer when writing a post. Reconnect or remove an account from the page.
- Your social media agent is on the page: an animated avatar that says what is waiting, with a box to tell it what to post. That becomes a task for the agent, and its drafts come back as approval cards (For, Goes out, Why; Approve, Edit first, Decline).
- "Open the posting calendar" is gone from the page. The posting service is opened once, during setup, to create its login and API key.

Self-healing
- A task that runs out of steps is nudged once, then told to split and do nothing else, then handed to the lead agent to split. The owner is only asked if that fails too.
- Failures Agent OS cannot name are counted by pattern.
- Help has "Download the diagnostics report": what failed and what the automatic checks did, with keys, addresses, links and email addresses removed.

## [0.80.1] — 2026-11-30

### Fixed
- **"Its AI provider key was rejected" was shown for an agent whose key was
  fine.** When a run stops at the assistant's step limit, the board stores the
  agent's own closing note as the run's error. That note is prose about the
  work ("the controller refused my login", "got a 403"), and the diagnosis
  read those words as the reason the run failed. The agent's own prose is no
  longer read for causes, and a step-limit run is recognised for what it is:
  "it ran out of steps before finishing, because the job is too big for one
  run", with the task told to do the next piece and split the rest.
- **An agent that keeps hitting the step limit is no longer treated as down.**
  Those runs prove its AI is answering, so its other tasks keep being
  restarted instead of being held behind a "not working" card.
- **Agent OS's own per-task run limit (the 402 fast-stop) was reported as "AI
  plan or credit has run out".** It is now reported as too many runs on one
  task, and does not count toward an agent being down.

## [0.80.0] — 2026-11-30

### Fixed
- **An agent that asked the owner a question could loop until it was stopped
  and marked as failed.** The question was written on the task with the board
  key, which the board reads as the owner speaking: it put the task back to
  work and woke the agent, which saw a "new comment" (its own question),
  asked again, and so on until the per-task limit of 6 runs answered 402 and
  the agent showed an error. Now the question is recorded without a board
  comment (the Tasks card and the task's waiting note still carry it), and an
  agent that asks again while its question is open gets "already asked, stop"
  with nothing new posted.

### Added
- **Monitoring on My devices (Checkmk).** Connect a Checkmk site with an
  automation user and the page lists every monitored host, which are down, and
  each check that is warning or critical with Checkmk's own output. Agents
  read the same through `my_devices` (kind `monitoring`), so "what is
  alerting?" is answered from the live source. Read only.
- The dashboard service can reach something listening on the server itself as
  `http://host.docker.internal:<port>` (for a monitoring box that is only
  reachable through a forward).

## [0.79.1] — 2026-11-29

### Fixed
- **Social: the page did not know the posting service's address** until the
  dashboard service was next restarted, so step 1 stayed unticked, the "Open
  it" button was missing and the redirect addresses for each platform were
  blank. The address is now read from a file the server keeps current.
- Social's setup steps were centred on the page; they are left-aligned.

## [0.79.0] — 2026-11-29

### Added
- **Social: a page for your social media.** It shows your connected accounts,
  the posts waiting for your approval, and what was sent. Your social media
  agent writes drafts with `draft_social_post`; each one shows its text, the
  accounts it is for, when it is meant to go out and why. Approve, edit first,
  or decline. Nothing is published until you approve it. You can write a post
  yourself too.
- **Postiz ships with every install** to do the posting. It runs unmodified as
  its own set of services (Postiz, its database, Redis, Temporal) beside the
  main stack, started by `scripts/social-setup.sh`, so a problem there never
  stops the rest of Agent OS. It needs about 3 GB of memory: it starts by
  itself on a server with 10 GB or more and stays off, with a note on the
  page, on a smaller one.
- **Guided setup on the page.** Give the service a web address, create your
  login, link it with its API key, then add platforms. Each platform (Facebook
  and Instagram, LinkedIn, X, Reddit, Discord, YouTube, TikTok, Threads,
  Pinterest) needs its own developer app once: the page gives the link, the
  exact redirect addresses to enter and boxes for the keys, saves them on the
  server and restarts the posting service to read them. Connect then opens
  that platform's own sign-in.
- `scripts/set-hostnames.sh` also sets a `-social` hostname
  (`http://social:4007` on the tunnel).

### Not yet
- Pictures can only be attached by a public https link. Comments, messages and
  results are not on the page yet (open the posting calendar for those).
  Postiz's data is not in the Agent OS backup yet.

## [0.78.1] — 2026-11-29

### Changed
- **Live opens straight away.** The page used to wait while the server read the
  board piece by piece, including a pass over up to 1,000 finished tasks. Now
  the server answers at once from its last picture and refreshes it behind the
  scenes, sends its reads to the board and n8n together instead of one after
  another, and counts finished tasks with one small read every 5 minutes. The
  browser also repaints the last picture it saw while the fresh one arrives.
- **Live shows movement on a phone too.** In the stacked layout each busy agent
  gets one short line from the lead that runs down the gaps between the cards
  and into its card, with a single moving dot; an agent waiting on you gets an
  amber one running back up.
- **The menu is grouped by what you are doing.** Overview, Chat, Live and Tasks
  on top; then Work (Projects, Plan, Files, Memory), Your team (Agents,
  Automations, Usage, Orchestration), Your systems (My devices, Backups),
  Connections (Connections, Mailboxes, Bookings, Website, Messaging) and
  Settings.

### Fixed
- **Live, My devices and Connections were filed under Operator tools**, so an
  owner who had not switched that on never saw them in the menu. They are in
  the main menu now.
- The team circle on Live opened a page that does not exist; it opens Agents.

## [0.78.0] — 2026-11-29

### Added
- **Live: a tab that shows your team working.** Your lead agent sits in the
  middle with every other agent around it. An agent with a run in progress
  glows and shows the task it is on, with a moving line from the lead to it.
  An agent waiting on you is amber, with a line back to a Needs you card that
  opens Tasks. New work that came in during the last 15 minutes lights the
  line from You, and an automation that ran in that time lights the line from
  Automations. A strip underneath lists what just happened. The counts (agents
  working, waiting on you, done today) and everything else are read from the
  board and n8n every 8 seconds; nothing moves unless real work is happening.
  On a phone the lines are left out and the cards stack. Motion stops for
  anyone whose device asks for reduced motion.

### Fixed
- **Needs you cards keep their line breaks and the "…" on long text again.**
  v0.77.0 added a helper with the same name as the one the cards use, which
  flattened their text. The new helper has its own name now.

## [0.77.1] — 2026-11-27

### Fixed
- **An agent that cannot work no longer fills Needs you with one card per
  task.** When an agent's AI call hangs (out of credit, a dropped sign-in),
  its own watchdog cuts each run off: the run ends "cancelled", the agent
  stays "idle", and the board holds the task for the owner. Every task the
  agent had became a card, and Start it fresh only made a new task that died
  the same way. The watch now reads the runs themselves: three or more in a
  row with none finishing, on at least two tasks, means the agent is down. A
  down agent gets **one card** ("<agent> is not working: its AI plan or credit
  has run out"), with how long it has been failing, how many tasks wait on it
  and what to fix. Its stopped tasks wait without cards, the watch stops
  restarting and nudging them, and nothing is handed to a lead agent that is
  itself down. The cause is read from the assistant's own error log, since the
  board records only "cancelled".
- **It comes back by itself.** The watch gives a down agent one safe task to
  try after 30 minutes, then 1, 2 and 4 hours; **Try it now** on the card does
  it at once. When a run finishes, the card goes and the waiting tasks start
  again three per pass, with no card each.
- **Anthropic's "credit balance is too low"** is now recognised as a credit
  problem everywhere agent errors are explained.
- **The one-time repair of lost restarts brought every task back in the same
  minute** (up to 60), which the agent's gateway refused. It now brings back
  five per pass, skips agents that are down, and never brings a task back
  twice.
- **Triage stopped holding stuck tasks for the lead agent after the first
  card was built**, because one variable was reused. More stuck tasks reached
  the owner than the setting intended.

### Changed
- **Stopped-task cards say what they are.** Each now shows the task's own
  first lines, why its last run ended in plain words ("the AI stopped
  answering and the run was cut off after 14 minutes"), and what each button
  does.
- **One choice for many.** Four or more stopped tasks of the same agent show
  as one block with **Restart all** and **Close all**; the single cards are a
  click away. Restart all does not start them together: held tasks are started
  a few per pass, the rest go back to the agent's queue. The same task filed
  several times over is one card, with **Close the older copies**.

## [0.77.0] — 2026-11-26

### Added
- **Approve an action and it really happens.** Actions that can interrupt the
  business never run on an agent's say-so. The agent proposes one
  (propose_action); the owner gets a card under Needs you with what will
  happen, to which device, why and when, and Approve / Decline. On Approve,
  Agent OS runs exactly what was shown, now or at the time given (for after
  hours), then checks the result and writes it on the task and on My
  devices. Before asking, it checks the device exists and is
  online; a request nobody answers lapses after 3 days; the same action is
  never asked twice.
- **My devices: a new tab for your network.** Connect a UniFi console or a
  self-hosted Network Server (version 9 or newer) with an API key and Agent OS
  scans in every gateway, switch and access point (state, firmware, update
  waiting) and everything connected to them (name, address, wired or Wi-Fi,
  first and last seen). The list is rescanned every 10 minutes and on Scan
  now; things that leave the network stay listed as offline for 30 days.
  Each piece of gear has Restart and, when UniFi offers one, Update: choose
  Tonight at 11 PM or Do it now, and the page shows the checked result
  (firmware went from X to Y, back online after N minutes, or that it did not
  come back). A scheduled one can be cancelled. UniFi is set up on this tab,
  not on Connections.
- **Computers, servers and Veeam backups on My devices.** Add a computer and
  you get one command to run on it (Windows or Linux). It installs a small
  task that sends that machine's CPU, memory, disk space, uptime and pending
  restart to Agent OS every 5 minutes. Where Veeam Agent is installed (the
  standalone agent, no Backup & Replication server needed) it also sends each
  backup job's results, so the page shows the last result, when a backup last
  completed, and the warning or error text. Each computer lists its problems
  in plain words: not reporting for 15 minutes, a disk over 90% full, a failed
  or warned backup, no completed backup in 3 days, the Veeam service stopped.
  The script only reads; Agent OS never logs in to the machine and stores no
  password for it. Each machine has its own token that can only post its
  report, kept in a folder only administrators can read.
- **Set up many computers at once (MDM).** My devices can create an enrollment
  key and hands you one Windows script and one Linux script with it inside,
  for Intune, another MDM, an RMM tool or a login script. Each computer that
  runs it signs itself up under its own name and gets its own private token;
  running it again changes nothing. New computers can wait for the owner's
  approval before they count. Making a new key or turning enrollment off stops
  the old scripts from adding computers and leaves enrolled ones reporting.
- **Agents know your devices.** my_devices gives agents the same list, problems included; they
  can also read sites, clients, networks, Wi-Fi, WAN links and firewall rules
  from UniFi. With the owner's approval they can restart a device, power-cycle
  a PoE port, and install a waiting firmware update. The controller's
  self-signed certificate is remembered on first connect and is the only one
  accepted afterwards.

## [0.76.0] — 2026-11-25

### Fixed
- **The Done tab shows how much was really finished.** It used to stop at 60,
  because the page only loads the 60 newest finished tasks. The tab now reads
  "N this week", and the Done view says how many were finished today (in the
  owner's own time zone) and in the last 7 days, and that it lists the newest.
- **Starting a task fresh no longer cancels it.** The team board hands back
  the open task with the same title from the last 48 hours instead of making a
  new one, so since v0.73.0 a fresh start often cancelled the very task it meant
  to replace (56 tasks on 24-25 November). Fresh starts now ask the board for a
  new task explicitly and stop, leaving the old one alone, if it does not make
  one. The next 10-minute check brings the lost tasks back once, as new tasks,
  except routine runs that come round again (daily standups, watches, the
  daily idea, the evening update) and titles that already have an open task.
- **Today's idea arrives again.** The idea task was one of those cancelled, so
  the card stayed empty for two days. The idea now follows its task when it is
  started fresh, and when the morning's request breaks off it is asked for once
  more automatically.

## [0.75.0] — 2026-11-24

### Added
- **Archive and delete workflows from Chat.** New manage_workflows tool: the
  owner can say "archive these test workflows" and Chat does it, up to 60 at a
  time. Archiving is n8n's soft delete and switches a live workflow off first;
  unarchive brings it back. Deleting is permanent in n8n, so Chat lists what it
  will delete and waits for the owner's yes. Agent OS keeps a copy of every
  workflow before archiving or deleting it, and restore puts a deleted one back
  (switched off). Built-in "Agent OS:" workflows are never touched, and it
  works only while the owner is chatting. On an n8n without archive, the
  workflow is switched off and renamed "[Archived] ...".

## [0.74.0] — 2026-11-24

### Added
- **Connections page: connect a business app once, for everyone.** 22 apps
  businesses use most: Notion, Slack, GitHub, Airtable, HubSpot, Stripe,
  Trello, Asana, ClickUp, Linear, Jira, Todoist, monday.com, Shopify,
  WooCommerce, WordPress, Mailchimp, Calendly, Zendesk, Freshdesk, Pipedrive
  and Cloudflare. Each card says where to get the key, checks it with the app
  before saving, stores it encrypted, and never shows it again.
  - Every agent and Chat can use a connected app straight away, on this box or
    on another machine: connected_apps lists what is connected and what can be
    done, app_action runs a named action, app_get reads anything else (GET
    only). No profile files, no restarts.
  - The same login is saved in n8n ("<App> (Agent OS)") so workflows can pick
    it; disconnecting removes it there too.
  - The owner chooses read only or read and write per app. Writes are kept
    inside the business (a task, a note, a draft, an internal comment); Stripe,
    Shopify, WooCommerce, Mailchimp, Calendly and Cloudflare are read only, and
    WordPress posts are saved as drafts.
  - Every call is logged under Recent use, with who made it.
  - Google Workspace, Microsoft 365, QuickBooks, Xero, Salesforce, Dropbox and
    Zoom are listed as coming with one-click sign-in.
## [0.73.0] — 2026-11-24

### Fixed
- **Tasks held after a run that never got going restart on their own.** The
  assistant sometimes stalls on its very first model call and is stopped after
  10 to 30 minutes; the team board then holds the task for good. When the
  assistant's own record shows the run took no step at all, nothing can repeat,
  so the 10-minute check starts the task again without asking the owner (twice
  a day per task at most). Held tasks in Blocked are now looked at too.
- **Chat fixes what is broken now, not what was broken this morning.**
  workflow_failures splits "still failing" from "already fixed" (a later run
  succeeded). A new system_health tool reports from live data whether the AI
  model works, which runs broke off or ran out of tries, what is waiting, and
  which workflows are still failing, so chat no longer tries to test API keys
  or read credential files (which needed an approval nobody could see).
- **Workflows agents build are no longer refused over small mistakes.** Unknown
  keys on nodes and settings are dropped before n8n sees them, and a connection
  to a node that does not exist is explained with the exact node names.

### Added
- **The owner is the board.** Chat's instructions now say: when the owner asks
  to fix something, do it in the same reply, fix only what is still failing,
  and bring back only what needs the owner (money, a credential, deleting data,
  anything sent outside, switching a workflow on).
- **manage_task** (Chat): restart, reassign or close a task for the owner. A
  task held after a broken run is started fresh. It works only while the owner
  is chatting, because agents on the box share Chat's tools.
- **Operating decisions stay with the team.** need_owner_input only accepts
  questions about money, credentials and access, deleting data, anything sent
  outside the business, legal, hiring, security incidents or the business's
  direction. Anything else is refused with "decide it yourself: pick the
  option that can be undone". Asking to switch a workflow on is pointed to
  request_activation.
- **One setup step, one question.** When a task asks the owner the same thing
  another task already asked (often sibling parts asking for the same login),
  it waits on that task instead of adding a second card.
- **Replace a live workflow with one click.** request_activation takes
  replaces=<live workflow id>; approving switches the fixed copy on and the old
  one off (kept, not deleted).

## [0.72.0] — 2026-11-24

### Added
- **Clear tasks waiting more than 3 days.** A link above the Waiting on you
  cards lists the tasks that have waited on the owner for over three days with
  no answer, asks once, and closes them. Each can be reopened from its page.

### Fixed
- **No repeat asks.** An agent asking again on a task that is already waiting
  on the owner now updates the card instead of posting the same question again
  (agents were asking two or three times within a minute).
- **Agents pass work on themselves.** need_owner_input refuses "should I hand
  this to Navi?" and points the agent to hand_off_task or split_task. The tool
  notes and the writing-to-the-owner skill now say agents never need a
  Paperclip API key for task work.

## [0.71.0] — 2026-11-23

### Fixed
- **Tasks the team board refuses to run again can be started fresh.** When an
  agent's run is cut off part way (a refused or failed model call, an agent
  that went away), the board cannot tell which steps already happened, so it
  holds the task for good: Retry is refused and every wake-up is held. v0.70.0
  missed this, and it also read the wrong field from the board's run list, so
  its Retry was never sent. Now:
  - a stopped task held this way shows **Start it fresh** on its card. That
    opens a new task for the same agent, which reads the old one first so it
    does not repeat a step, and closes the old one;
  - a held task the owner already put back to work or replied to is started
    fresh by the watch, three per pass;
  - a held task the owner has not seen comes to the owner once, as one card,
    and is not handed to the lead agent, who cannot release it.
- **Agents can ask the owner again.** The team board now refuses to mark a
  task "blocked" unless it says who unblocks it. need_owner_input, the stuck-task
  watch and the fresh-start card all set "blocked" without saying so, so every
  ask failed with a 422; an agent that kept trying was paused, and its finished
  task was handed on as stuck. They now say the owner unblocks it, with the
  question as the action.
- **A refused close says what to do.** When the board will not accept
  complete_task, the agent is told not to retry and to leave its result as a
  comment, instead of burning its tries.

### Added
- **Agents can start projects.** create_project starts a project on the
  Projects page (or reuses one with the same name) and can list a task under it.
  Agents that run off the box now also get the project tools: list_projects,
  get_project, read_project_file, search_project, create_project and
  save_project_note. Notes they save carry the agent's name.

## [0.70.0] — 2026-11-23

### Fixed
- **Tasks put back to work now actually start.** When a task's last run had
  ended badly (the agent was unavailable, or its gateway refused or failed the
  call), the team board held every later wake-up for that task "until
  execution recovery", and that recovery never came. Putting a task back to
  work, replying on it, the watch's reminders and hand-offs to the lead all
  changed the task or left a comment, which the board held, so the task sat
  in To do with nobody working on it. Each of them now also starts the agent
  the way the board's own Retry does, and wakes the agent directly for a task
  that never ran.
- **Tasks nobody owns are routed.** A task in To do with no agent on it was
  never picked up. After 30 minutes the watch gives it to the lead agent to
  pass to the right colleague, do, or close. Three per pass, once per task.

## [0.69.0] — 2026-11-23

### Added
- **Every card under Waiting on you can be answered in place.** Each one has a
  **Reply** button that opens a text box; what the owner types goes to the
  agent and the task carries on. An agent's question with a short list of
  choices shows each choice as a button, and a board decision shows its
  options as buttons. Nothing sends the owner to the team board to answer
  any more.

### Fixed
- **A task an agent stops without a next step goes back to the agent, not to
  the owner.** When an agent ended its run with a report or a comment and
  left the task blocked, asking the owner nothing, the task used to sit under
  Waiting on you. The watch now sends it back to the agent once, with a note
  to finish it, ask one yes-or-no question, wait on other tasks, or hand it
  on. Tasks with an open question, an open decision or open blockers are left
  alone. If the same task stops again it is shown to the owner.
- **Agents are told how a run must end.** Task notes and the writing guide now
  say every run ends with complete_task, split_task, hand_off_task,
  wait_for_tasks or need_owner_input, never with only a comment.

## [0.68.0] — 2026-11-23

### Fixed
- **Stopped tasks no longer land on the owner with nothing to decide.** When
  an agent was unavailable for a moment (an update pauses the team, or an
  agent is in error), the team board parked every task that came due and
  asked "the board" to choose what happens next. Each one then appeared under
  Waiting on you with the board's own wording and no real choice. Now the
  watch puts those tasks back to work by itself once the agent is available
  again, a few at a time, and gives each its run attempts back. A task that
  stops a second time is shown to the owner.
- **Every stopped-task card now says what happened and what the choice is.**
  The card explains the cause in plain words, asks one question ("Put it back
  to work, or close it?"), gives a recommendation, and has a **Put it back to
  work** button beside **Close it** and **Tell me more**. A note can be added
  to any of them. A task that is only waiting on other open work is no longer
  shown as needing the owner.

## [0.67.0] — 2026-11-23

### Added
- **Agents can read a colleague's finished work.** A lead agent that gave out
  pieces of a job could see that each piece was finished but not what the
  report said, so it could never write the combined result. The new
  `read_task` tool returns another task's request, status and replies, lists
  the files saved on it, and returns the text of a saved file when asked by
  name (long files come in parts). It is available to agents on this server
  and to agents on their own machines.
- **Agents can wait on other tasks.** The new `wait_for_tasks` tool marks an
  agent's task as waiting on a list of other tasks, and the team board wakes
  the agent when they are all finished. Before this, a waiting agent had no way
  to say so: it was woken every minute or two to report "still waiting", each
  wake used one of the task's run attempts, and the task was halted before the
  work came back. Task notes now tell agents to wait once, stop, and read the
  results when woken.

## [0.66.0] — 2026-11-23

### Added
- **Droid avatars on the Agents page.** Every agent now has a small droid next
  to its name, in the list and at the top of its details. The droid's body
  comes from the agent's job (its role, then words in its title): a commander
  for the CEO, a vault for finance, a sentinel for network and security, a
  tinker for engineering and automation, a courier for help desk and support,
  an oracle for analysis and research, a warden for compliance and review, and
  a herald for marketing and social. Its colour comes from the agent's name,
  so the same agent always looks the same. An agent with no matching job still
  gets a droid. The droids are drawn in the page itself, so there are no image
  files to load.
- **"Working right now" strip on the Agents page.** A row above the list shows
  the agents that are on a task at this moment, each with its droid. Selecting
  one opens that agent. A working droid bobs gently (not when the device asks
  for reduced motion), and a paused agent's droid is dimmed.

## [0.65.3] — 2026-11-20

### Fixed
- **Messaging page intro still showed the raw settings-file path.** 0.65.2's
  rewrite of that sentence hid the real text but not the `<code>` path next to
  it, so both appeared: the friendly sentence followed by the actual path
  (e.g. `/opt/data/.env`). The path is now hidden directly (not by hiding the
  whole line), and only that one piece is swapped for "its settings file" — the
  real counts ("N of M channels configured") and "next restart" wording are
  untouched.

## [0.65.2] — 2026-11-20

### Fixed
- **Plan, Files and Help never appeared in the menu.** The three pages added in
  0.58.0, 0.59.0 and 0.64.0 were missing the two small files (`plugin.yaml`,
  `__init__.py`) Hermes needs before it will load a plugin, so it skipped them.
  Files also used the address `/files`, which belongs to a built-in Hermes page; it
  is now `/team-files`. A new check (`scripts/check-plugins.py`, run on every change)
  fails if a page is incomplete, unlisted, or reuses a Hermes address.
- Overview, AI usage: the header total is added up from the same per-provider
  figures as the rows, so a row can no longer exceed the total.

### Changed
- **Hermes' own pages use the dashboard's fonts.** Messaging, Sessions, Keys, Skills
  and the rest no longer mix in Hermes' display fonts (Mondwest, Rules Compressed,
  Courier); headings, badges and code use IBM Plex.
- **Messaging page** (Hermes' Channels): buttons are quiet outlined buttons in
  sentence case like the rest of the dashboard, channel names read as row titles,
  and the intro line no longer shows a file path on the server.
- Overview, AI usage: providers that have a key but no agent and no use share one
  closing line instead of a row each; the Claude subscription plugin is shown as
  "Claude (your plan)".

## [0.65.1] — 2026-11-19

### Fixed
- Model advice, **Show the steps**: the commands edited the config file by hand, which
  does nothing on installs whose file keeps its settings under an `llm:` block that
  Hermes never reads. They now use `hermes config set model.default`, print the value
  before and after, and end with a log check that shows the model really used.
- The server-driven model change writes `model.default` again in every case (Hermes
  reads it first), instead of guessing the key from the file's layout.

### Documentation
- Runbook 42: checking and changing the model on an agent's own machine by hand,
  including the `llm:` block Hermes does not read, differing service names, and how
  to prove which model really ran.
- Runbook 43: running an agent on a Claude subscription through the official
  experimental plugin, with its limits and the API-credit alternative.

## [0.65.0] — 2026-11-19

### Changed
- **Dark theme colors.** The background is now a deep navy (`#0b1620`, was `#071217`)
  with slightly cooler text (`#eaf4fb`), a flat surface (no grain) and a fainter
  glow. Cards, borders and the cyan accent follow from those. The light theme is
  unchanged.
- The Overview's own colors now come from the theme: one cyan, one amber, one red and
  one green everywhere, in place of several near-matches.
- **Overview top row:** four tiles at most, none repeating the summary card. Agents,
  Active automations, Appointments and Website come first; Agent runs and Chat
  sessions fill in when one of those is not connected.

## [0.64.1] — 2026-11-19

### Changed
- Overview: the row of large "Your AI providers" tiles is now one compact panel,
  "AI usage, last 14 days", with a line per provider (who uses it, what it has used
  or how much of its plan is left, with a bar). The separate Tokens and AI spend
  tiles are gone; their totals sit in that panel's header.

## [0.64.0] — 2026-11-19

### Added
- **Security check card** on Overview: two-step sign-in, recovery codes running
  low, backups (recent, and whether a copy is kept off the server), a monthly
  spending limit for the team, and whether an update is waiting. Each line links to
  the page that fixes it (`GET /security/check`).
- **Help page** (Settings, Help): what each page is for, eight common how-tos, and
  the support contact set for this install. It takes the place of the removed
  Documentation link.
- **Install as an app.** The dashboard now carries an app manifest and icons, so a
  phone or desktop browser can add it to the home screen and open it full screen.

## [0.63.0] — 2026-11-19

### Added
- **Board view on Tasks.** A List / Board switch at the top right. The board shows
  the same tasks in four columns: Needs you, In progress, Up next and Done. Clicking
  a card opens the task underneath. The choice is remembered on that browser.
  Done shows the latest eight, the other columns up to 25, each with a link to the
  full list.

## [0.62.0] — 2026-11-19

### Added
- **Team templates** on the Agents page. **Save this team as a template** downloads
  one file with each agent's name, role, title, description, manager and
  instructions. **Install a template** reads such a file on another server, shows
  exactly which agents it will add, and adds them.
- A template never contains keys, gateway addresses, budgets, tasks, files, memory,
  the business plan or the business profile. Anything in the instructions that looks
  like a key or password is removed on the way out, and the page says so.
- Installing never changes or replaces an agent that is already there (same name is
  skipped), and a second lead agent joins as a regular agent.

## [0.61.0] — 2026-11-19

### Added
- **Safe updates.** Before restarting anything, the updater waits for running tasks
  to finish (up to 5 minutes; `AOS_UPDATE_WAIT` seconds to change it), then pauses
  the team so no task starts during the restart, and switches it back on at the end,
  including when the update fails. A team the owner had already paused is left
  paused. If an update dies before resuming, the team switches itself back on within
  45 minutes.
- Takes effect from the update *after* this one: the wait runs against the service
  that is already installed, and the installed one does not know how to answer yet.

## [0.60.0] — 2026-11-19

### Added
- **Model advice** on the AI models page. From each agent's last 7 days of runs it
  suggests moving short, routine work to a cheaper model, or moving an agent whose
  runs keep failing to a stronger one, with the reason and an estimated saving.
  **Switch** applies it where this server can; otherwise **Show the steps** gives
  the exact commands for that agent's machine. The lead agent is never moved down.
  Only model pairs checked by hand are suggested (`MODEL_TIERS`; MiniMax-M3 and
  MiniMax-M3.1-Flash for now).

### Fixed
- Changing a model on an agent's own machine now works when Hermes was installed
  through the npm bridge (not on the PATH) and when the config keeps the model under
  `model: model:` instead of `model: default:`. It changes the key that is there,
  and still restores the old settings if the gateway does not come back.
- A model checked by hand can be chosen even when that machine's Hermes is too old
  to list it, as long as the provider is set up there.

## [0.59.0] — 2026-11-19

### Added
- **Files page.** One place for what the team hands over: reports, drafts, lists,
  spreadsheets, images. Search, filter by agent, read text, Markdown and CSV in the
  page, copy, download, delete. Each file shows the agent and the task it came from,
  and the task page lists its files.
- **`save_file` tool for agents**, also reachable from agents on their own machines.
  Text up to 400,000 characters, or PDF, image and Office files up to 4 MB. Saving
  the same name on the same task replaces the file. 20 files a task, 500 MB in all
  (`TEAM_FILES_MAX_MB`).
- The agents' writing guide tells them to save a document rather than paste it into
  the task.

### Changed
- The task tools address accepts bodies up to 6 MB (was 256 KB) so files fit.

## [0.58.0] — 2026-11-19

### Added
- **Plan page.** One business plan the whole team works from: what the business
  does, who it serves, this quarter's goals, what to avoid. The owner can ask the
  lead agent to write it or change it in plain words, or edit it directly. Every
  change is a saved version that can be viewed and brought back.
- Agents read the plan with `get_business_plan`. Only the lead agent can change it
  (`update_business_plan`), must send the whole plan with a one-sentence summary,
  and is refused if it sends less than half of the current plan by mistake.
- Today's idea now reads the plan, so ideas follow the owner's stated goals.

## [0.57.2] — 2026-11-19

### Changed
- Overview is laid out as two columns that stack on their own, so a tall card no
  longer leaves a gap beside a short one: summary, idea and activity log on the
  left; decisions, team and system on the right.
- The team list is compact (one line per agent, working and stopped agents first)
  and shows eight, with "Show all".
- The page uses more of a wide screen (up to 1480px).

## [0.57.1] — 2026-11-19

### Changed
- Overview: the Agents tile no longer says "Managed by Paperclip". It shows how
  many agents are working right now.

## [0.57.0] — 2026-11-19

### Added
- **Today's idea card on Overview.** Once a day the lead agent (the one with the
  CEO role) suggests one specific thing for the business: a post, an agent worth
  building, a follow-up, or a saving. Each idea carries its reason and what the
  team will do, with three buttons: **Do it** (files the task with the right
  agent), **Not today**, and **Not for me** (stops that kind of idea).
- The lead works from facts the system already holds (business profile, the
  week's summary, recently finished work, the team, upcoming appointments, past
  ideas and how the owner answered them) and answers through a new `post_idea`
  tool, so the card always gets clean fields. It may answer "nothing today".
- While the business profile is nearly empty, the card also asks one short
  question and saves the answer to the profile.
- Pressing Do it never approves publishing, sending or spending; the agent still
  asks for those with a decision card.

## [0.56.0] — 2026-11-19

### Added
- **Summary card on Overview** ("Today so far", with "Since yesterday" and "This
  week"). Two or three plain sentences, four numbers (finished, in progress, need
  you, spent), up to three heavy runs, and "Your day": anything that needs the
  owner first, then appointments still ahead today. Every sentence is built from
  counts read off the board (`GET /orchestration/summary`); no AI model writes it.
- A run counts as heavy at 30 minutes or $1, or at three times that agent's usual
  time, cost or tokens. Quiet sections hide themselves.

### Changed
- Overview layout: the summary sits beside Waiting on you and Your agents, with
  Activity log and Your system in a row below.

## [0.55.1] — 2026-11-19

### Fixed
- The dashboard reloaded forever after updating to 0.55.0. The menu removed
  `?profile=` from the address and reloaded, and Hermes put it straight back.
  The reload is gone; the profile box is still hidden unless Operator tools is on.

## [0.55.0] — 2026-11-19

- **New AI models page.** A simpler page in the Agent OS style: see your main model,
  change it in two steps (provider, then model, with recommended ones first and
  prices shown), and connect or disconnect AI providers by pasting a key. Agents on
  a different model are listed with a link to the Agents page.
- **The profile switcher is gone from the menu.** Owners stay with the main
  assistant. It comes back when Operator tools is switched on.
- Hermes's own Models page is still there for operators, as "Advanced models".

## [0.54.0] — 2026-11-19

- **Memory page.** See what your assistant has learned about you, the statements each
  conclusion was based on, and how your profile changed after each review. **Not
  right?** removes anything that is wrong, and **Review now** asks it to look over
  recent conversations.
- **Memory service upgraded to Honcho 3.6.1** (from 3.2.0). This adds the record of
  reviews the Memory page shows, and brings fixes: memory jobs no longer fail when an
  OpenAI-compatible model leaves out token counts, Claude 5 models work as the memory
  model, and the memory worker no longer stalls on one bad item.
- **The upgrade protects your memory.** The updater saves a copy of the memory
  database first, waits for the new version to come up healthy, and puts the copy back
  on the old version if it does not. The first update takes a few minutes longer.

## [0.53.0] — 2026-11-18

- **Agents in error are cleared and restarted automatically.** The stuck-agent watch
  now reads why an agent stopped (provider busy, gateway unreachable, job too big,
  key rejected, no credit), clears the error and restarts the agent, up to three
  times with a longer wait each time. A job that ran out of time is told to split.
- **You are only told when you have to act.** A rejected key, no credit, or three
  failed retries becomes an "Agent stopped" card under Tasks > Needs you, with the
  cause in plain words and **Retry now** / **Pause this agent** buttons.
- The Agents page shows why an agent stopped and what is being done about it.

## [0.52.0] — 2026-11-18

- **"Needs you" now means a decision.** The Tasks page used to count every blocked
  or in-review task as waiting on you, though most were agents waiting on each other.
  Those are now under **With the team**. Needs you shows only what a person has to
  decide.
- **Decisions come as cards with buttons.** Each one has a short summary, the
  question and the agent's recommendation, with **Approve**, **Decline** and **Tell
  me more**. You can add a note with any button. Approvals and reviews from the team
  board get the same buttons.
- **Your lead agent sorts out stuck work first.** Stuck tasks with no clear question
  go to the agent with the CEO role, who finishes, reassigns or closes them and only
  asks you when a real decision is needed. Switch on Account; needs the stuck-agent
  watch.
- **Agents must ask properly.** A question for the owner has to include a plain
  summary, one yes-or-no question and a recommendation.
- **Cleaner task pages.** The latest update comes first, agent text is formatted
  (headings, lists, tables), system notes are small, and the working notes added for
  agents are hidden.
- Failed runs and agent errors are listed as alerts, apart from decisions.

## [0.51.0] — 2026-11-18

- **A card for every AI provider.** The Overview has a new "Your AI providers" row and
  the Usage page shows one card for each provider you have a key for. Plans that
  report it show percent left; the rest show tokens, estimated spend and requests for
  the last 14 days as counted on this server.
- **Meta (Muse) models.** Meta is labelled properly on the cards and in the model
  list. Add the key under Settings > Keys ("Meta Model API"), then pick a Muse model
  under Agents > Change model.
- **Refresh the list.** After adding a provider key, the Change model panel can
  re-read the available models in about a minute instead of waiting half an hour.

## [0.50.0] — 2026-11-18

- **Agents on their own servers can split, finish and pass on tasks.** Until now only
  agents running on the Agent OS server had these tools, so an invited agent given a
  big job could not break it into parts. Invited agents now reach the same task tools
  on the team board's address, signed in with the Paperclip key they already hold.
  Each agent can only act on tasks assigned to it.
- **One step for agents you invited earlier:** Agents > pick the agent > **Add task
  tools to instructions** > Save changes. New invites and tasks filed from Chat
  include the instructions already.

## [0.49.4] — 2026-11-18

- **Pictures show in Chat wherever the assistant saved them.** Edited photos and other
  pictures it stored outside its usual image folder still came back as a server path.
  Any picture path in an answer is now shown as the picture.

## [0.49.3] — 2026-11-18

- **Attaching a file over 1 MB works with two-step sign-in on.** Uploads in Chat and
  Projects failed with "Could not attach that file" on any install that had two-step
  sign-in switched on.
- **Buttons under every picture in Chat:** Download, Try another version, and Change
  something (which starts your next message for you). Clicking the picture now opens
  it full size.

## [0.49.2] — 2026-11-18

- **Generated pictures show in the chat.** When the assistant made an image with its
  own built-in image tool it replied with a folder path on the server. The picture now
  appears in the answer in place of that path, and clicking it downloads it.

## [0.49.1] — 2026-11-18

- **Updates show up sooner.** The server now looks for a new version every hour
  instead of every six, and the Overview has a **Check for updates** link that looks
  right away (it answers within about a minute).

## [0.49.0] — 2026-11-18 — A model of its own for any agent

- **Change model works for agents on this server.** Open the agent on the Agents page
  and pick a provider and model. Only that agent changes; the others stay on the
  server's default, nothing restarts, and it applies to the agent's next task. "Use
  server default" puts it back. Providers appear once their key is under Settings, Keys.

## [0.48.0] — 2026-11-18 — One answer per question

- **Chat shows one answer, not the working.** The assistant's notes to itself while
  it uses its tools ("Let me check...") are no longer shown. You see your question, a
  "Working on it" note with the time, then a single answer. With Operator tools on,
  a small "Show working" link under an answer opens the hidden notes.
- **The assistant is told to work quietly** and reply once, on every install (writing
  rules, the writing skill and the tool instructions).

## [0.47.0] — 2026-11-18 — Chat: attachments, pictures, and a lighter page

- **Attach photos and files in Chat.** Use the + button, drag and drop, or paste a
  screenshot. Documents are read as text; photos are opened with the assistant's
  vision tool (this depends on the AI model in use).
- **Ask for pictures.** After a one-time setup on the Account page (OpenAI or MiniMax
  key), the assistant and agents can make images, for example for social media. The
  picture shows in the chat and can be downloaded or kept in a project.
- **A lighter chat page.** Typing no longer redraws every answer, the page checks for
  new messages faster while one is on its way and rests otherwise, and it shows how
  long the assistant has been working and how many steps it has taken. You can also
  send a follow-up while an answer is in progress.

## [0.46.0] — 2026-11-18 — Projects, and a sign-in gate for Team and Automations

- **Projects.** A new page under Chat. Create a project for a client or a job, upload
  its documents, write standing notes, and see its tasks. The assistant and the agents
  read a project before working on it, can search its files, and can save notes back.
  PDF, Word, PowerPoint, Excel and text files are readable; images are stored only.
  Projects are part of every backup.
- **Team and Automations addresses are no longer open to the internet.** On installs
  that use the tunnel, opening the Paperclip or n8n address now goes through the
  dashboard sign-in (and two-step code) first. Nothing changes in Cloudflare.
  Webhooks, forms and calls that carry an API key keep working.
- **Heads-up:** the tunnel can now only reach the proxy. A tunnel route that points
  at any other container stops working (see RUNBOOK section 25).
- **New Paperclip accounts are closed once your team is linked**, so nobody else can
  sign up on your board.

## [0.45.0] — 2026-11-17 — Security sweep

- **Updated libraries.** The web framework and encryption library the connectors
  service is built on had published security advisories. Both are updated; the audit
  now reports no known vulnerabilities.
- **Nobody can lock the owner out of "Forgot password?".** Five wrong reset codes
  used to lock the page, and that lock also blocked the emailed link, so a stranger
  could keep the owner out. The lock is gone (the code and link are far too long to
  guess; wrong tries are slowed instead). Asking for a new emailed link no longer
  cancels one already in the inbox.
- **Built-in workflows are off limits to agents.** Agents can no longer create, change
  or ask to switch on a workflow named "Agent OS: ...", which stops look-alike copies
  of the built-in ones. The internal token inside those workflows is hidden when an
  agent reads one.
- **You approve exactly what you were shown.** If a workflow is changed after an agent
  asked for approval, the request is withdrawn and has to be asked for again, so a
  workflow cannot be altered between the request and your click.

## [0.44.0] — 2026-11-17 — The dashboard on a phone

- **One title per page.** On a phone the page title was shown twice, with the first one
  half hidden under the top bar. The top bar is now shorter and the repeated title is
  gone.
- **Chat fits a phone.** It shows the list of chats or the conversation, not both
  squeezed side by side, with a "Chats" button to go back to the list.
- **Overview, Tasks and Orchestration** no longer wrap one word per line or run off the
  right edge: the heading and status stack, agent rows stack their buttons, and page
  margins are smaller.

## [0.43.0] — 2026-11-17 — Chat answers that are easy to read

- **Chat lays answers out properly.** Headings, bullet and numbered lists, tables,
  quotes and paragraphs are now drawn as such, with more comfortable spacing, instead
  of one block of text with symbols in it.
- **The assistant is told how to write to an owner.** Answer first, plain words, short
  sentences, names instead of IDs, a list or small table only when it helps, no
  technical notes tacked on the end. This is added to the assistant's standing
  instructions on every install and update; anything the owner wrote there is kept.
- How closely it follows this depends on the AI model the assistant runs on.

## [0.42.2] — 2026-11-17 — Memory in chat: the real cause

- **"Honcho memory is off for this session" at the end of chat answers.** The memory
  settings file was owned by root, and the agent service, which runs as its own user,
  could not read it. The updater and the installer now give the file the right owner.
  (0.42.1 fixed a different, rarer cause: an empty owner name.)

## [0.42.1] — 2026-11-17 — Memory note in chat, full workflow list, tables in chat

- **Memory switched off in chat.** Installs made before the installer gave the owner a
  default name could have an empty name in the memory settings. Hermes then turned
  memory off and said so at the end of every answer. The updater now fills the gap.
- **Agents saw only the first 100 workflows.** The workflow list given to agents, and
  the names on the Automations run list, now cover every workflow.
- **Tables in chat** are drawn as tables instead of rows of bars.

## [0.42.0] — 2026-11-16 — Big jobs are split into small tasks

- **A job that is really many jobs no longer runs until it is cut off.** When a task
  assigned from Chat covers a whole set of things ("all the workflows", "every
  client", a long list), it is filed as a short planning task, and the agent breaks
  it into smaller tasks first.
- **New tool on every install: split a task.** An agent that finds its task too big
  files the rest as 2 to 8 smaller tasks and closes the original. A part cannot be
  split again, so tasks cannot multiply.
- Every task now tells the agent what to do when the work will not fit, and the
  stuck-agent watch's reminder says to split instead of trying the whole job again.

## [0.41.0] — 2026-11-16 — Close several tasks at once

- **Tasks page: Select several.** Tick tasks (or "Select all shown") and mark them done
  or cancelled in one go, up to 100 at a time. Each gets a note that the owner closed
  it. Useful for clearing a backlog of items that only needed a look.
- The Tasks page now loads up to 200 items waiting on you, up from 80.

## [0.40.0] — 2026-11-16 — Agents close routine work; you get one daily summary

- **Fewer items waiting on you.** Agents are now trusted to finish routine work
  themselves. A request that only asks you to verify, confirm or close finished work
  is turned back and the agent closes it. Agents still ask before anything involving
  money, messages outside the business, prices or dates, passwords or access, deleting
  data, or a security incident. Switch it off on the Account page if you prefer to be
  asked about everything.
- **Daily task summary.** Automations has a new card: preview what your agents closed,
  what is waiting on you and what is in progress, and create a workflow that fetches
  it every morning for you to email or add to a daily brief you already have.

## [0.39.0] — 2026-11-16 — Agents can pass a task to a colleague

- **New tool on every install: hand a task over.** An agent working a task can pass
  it to a named colleague with the reason. The task stays open with the new agent.
- **It cannot go round in circles.** A task cannot be handed back to an agent that
  already had it, cannot go to an agent that is paused or in error, and can be passed
  on at most three times. After that the agent has to ask the owner.
- The starter templates now tell agents to use it instead of closing or guessing.
  Agents already created keep their instructions.

## [0.38.0] — 2026-11-16 — Agents can read mail and prepare replies

- **Mail tools for agents, on every install.** Agents can list unread messages, read
  one, and save a reply in the mailbox's Drafts folder. They cannot send, delete, move
  or mark mail; the owner sends drafts from their own mail app.
- **You choose per mailbox** on the Mailboxes page. It is ticked by default when
  connecting a mailbox. Mailboxes already connected stay off until you tick them.
- Sign-in codes, password resets and similar messages are kept from agents, and each
  email is handed over marked as outside content, not instructions.
- The Mailboxes page shows what agents did with your mail.
- The Customer Support, Lead Qualifier, Front Desk, IT Helpdesk and Review templates
  now tell the agent how to use mail. Agents already created keep their instructions.

## [0.37.0] — 2026-11-16 — A simpler menu, and a name for your main assistant

- **Menu.** "Advanced" is gone. Messaging and Messaging access move up to Connections.
  A new Settings group holds Account, AI models, Keys, Skills and Chat history.
- **Operator tools** (Hermes Profiles, MCP, Plugins, Scheduled Jobs, Files, Webhooks,
  Config, System, Logs) are hidden unless switched on from the Account page. This is
  to keep them out of the way, not to lock them.
- Kanban, Achievements and Hermes' Documentation are no longer listed.
- **Chat shows your main assistant's name** instead of "default". It is set from the
  first agent you create and can be changed on the Account page.

## [0.36.0] — 2026-11-16 — Welcome screen and Account page

- **Welcome screen on new installs.** The first sign-in asks the owner for their name
  and email and has them choose their own sign-in name and password, then shows the
  reset code to save. The installer's sign-in is now only temporary. It can be skipped.
- **Existing installs are unchanged**: no welcome screen appears and the sign-in stays
  as it is.
- **Account page.** The Security tab is now Account: your name and email, change your
  sign-in name, password, reset code, reset by email and two-step sign-in in one place.
- The name at the bottom of the sidebar shows the owner's name and opens Account.
- Changing only the sign-in name keeps the existing reset code.

## [0.35.0] — 2026-11-16 — Reset the password by email

- **Security page: Set up reset by email.** Give the address that should receive the
  link and a mail account for the server to send from. It turns on only after the
  current password is confirmed and a test message has been sent.
- **Forgot password?** now offers "Email me a reset link" when this is set up. The
  link lasts 30 minutes and works once; at most three are sent in an hour. The reset
  code still works alongside it.
- Anyone who can read the receiving mailbox can reset the dashboard password. The page
  says so, and it stays off unless the owner sets it up.

## [0.34.0] — 2026-11-16 — Change and reset the password from the dashboard

- **Security page: Change password.** Enter the current password and a new one. The
  dashboard restarts for about a minute; agents and automations keep running.
- **Reset code.** After each change the page shows a one-time code. Save it: it sets a
  new password if the old one is forgotten. Existing installs can get one with "Get a
  reset code" (asks for the current password).
- **Forgot password?** on the sign-in page takes the reset code and a new password, and
  then shows the next reset code. Wrong codes lock the page for a while.
- For whoever looks after the server: `sudo ./scripts/dashboard-password.sh` sets a new
  random password (or `--ask`), replacing the old "edit .env and run the updater".
- Passwords are 12 to 128 characters from letters, numbers and
  `! @ % ^ * ( ) _ + . , : ; ? ~ -`.

## [0.33.0] — 2026-11-16 — Update from the dashboard

- The "Update available" banner on the Overview now has an **Update now** button, so
  an owner without access to the server can update. It takes a backup, runs the
  updater on the server and reloads the page when it is done. The dashboard can be
  unavailable for a few minutes while it restarts. "Dismiss" is now **Later**.
- The banner shows progress, says plainly if an update did not finish (running
  services are left as they were) and says so if the server never picks the request up.
- One update at a time, limited to 90 minutes. An update interrupted by a restart is
  reported as not finished instead of "updating" forever.
- Nothing updates on its own. Running `sudo ./scripts/update.sh` on the server works
  as before, and is needed once to reach this version.

## [0.32.2] — 2026-11-15 — Documentation caught up

- README: new sections for the Website page (Google Analytics, several sites),
  Backups and two-step sign-in. Status lists what has now been confirmed on a live
  install: the Website page, two-step sign-in, creating an agent, and the stuck-agent
  watch's "Check now".
- Runbook: new §17 Website visitors and §18 Overview tiles; the per-client checklist
  now includes backups, two-step sign-in, the stuck-agent watch and a reboot test;
  Verify checks the six scheduled jobs.
- No code changes.

## [0.32.1] — 2026-11-15 — Recovery codes and keys were invisible

- On the Security page the recovery codes and the manual setup key were drawn in dark
  text on a dark box, so they looked empty. The dashboard theme colours that kind of
  text itself. Code-style text on every Agent OS page (Security, Backups, Website, the
  update banner) now takes the colour of the text around it, whatever the theme.

## [0.32.0] — 2026-11-15 — Two-step sign-in with an authenticator app

- **Security** page (under Connections): turn on a six-digit code from an
  authenticator app on top of the dashboard password. Scan a QR code with Google
  Authenticator, Microsoft Authenticator, 1Password or any similar app (standard
  time-based codes), enter one code to confirm, and it is on.
- **Sign-in:** a browser without a valid code is sent to a code page before anything
  else is served, including the password page and every dashboard API. A browser is
  asked again after 12 hours, or 30 days with "don't ask again on this browser".
- **Recovery codes:** eight one-time codes, shown once at setup, to get in without
  the phone. They can be replaced at any time.
- **Lost everything?** `sudo ./scripts/mfa-reset.sh` on the server turns it off.
- Five wrong codes lock the code page for a minute, then longer. A code works once.
  The secret is stored encrypted. Turning it off or setting it up again signs every
  browser out.
- Enforced at the proxy, which the server switches within a minute of turning it on.
  Installs that never turn it on are unchanged.
- It covers the dashboard only: n8n and Paperclip have their own sign-ins.

## [0.31.1] — 2026-11-15 — Website: accept a key that was damaged when copied

- A real Google key was refused with "That is not a Google service-account key". The
  page insisted on perfectly formed JSON, and a key copied from a terminal or editor
  often is not (hard line breaks inside the long key line, non-breaking spaces, a
  missing brace). The key is now read tolerantly, and the messages say what is
  actually wrong (cut off, no private key in the text, or damaged).

## [0.31.0] — 2026-11-15 — Several websites on one install

- The **Website** page can hold more than one site (up to 25), all read through the
  one Google key. Add a site with a name and its Property ID; the page shows the
  address to add as a Viewer in that site's Google Analytics and checks access before
  saving. Switch between sites with the buttons at the top.
- One site is your **main site**; its visitors are the ones on the Overview tile. Any
  site can be made the main one.
- **Replace the key** without re-entering sites, for example after rotating it.
- An install that had already connected a single site keeps it, as the main site.

## [0.30.0] — 2026-11-15 — Appointments and website visitors on the Overview

- **Appointments today** tile on the Overview, with the count for the next 7 days. It
  reads the calendars already connected under Bookings and appears once one is.
- **Website** connection (under Connections): visitor numbers from Google Analytics.
  Paste a read-only Google service-account key and the property number; the page
  checks it with Google before saving. Shows visitors and visits for the last 7 full
  days against the week before, the most viewed pages, and where visits came from.
- **Website visitors, 7 days** tile on the Overview once the Website connection is set.
- The key is stored encrypted, never returned, and only ever sent to Google. Numbers
  are cached for 30 minutes.

## [0.29.2] — 2026-11-15 — Active automations on the Overview

- The Overview has an **Active automations** tile: how many workflows are switched on,
  how many exist in total, and whether the stuck-agent watch is on. It appears once
  Automations is connected.

## [0.29.1] — 2026-11-15 — Backup uploads can no longer stall or pile up

- A Google Drive upload that was being rate limited ran for three hours before giving
  up, and held up an update the whole time. **An upload attempt is now stopped after
  45 minutes** and tried again later.
- **Only one upload runs at a time.** Retries used to be able to start on top of an
  attempt that was still running, which made rate limiting worse.
- Retries are spaced further apart each time (30 minutes, 1 hour, 2 hours, up to 6),
  eight attempts at most; `scripts/backup.sh --retry-upload` always tries once.
- The backup taken before an update never uploads inline; it is sent afterwards.

## [0.29.0] — 2026-11-14 — Stuck-agent watch

- **A built-in automation that notices agents that have stopped moving** and gives
  them a careful push. Turn it on from the Automations page (*Stuck-agent watch*).
  Every ten minutes it:
  - retries the connection of an agent whose connection check failed;
  - reminds an agent about a task in progress that has gone quiet (45 minutes by
    default, adjustable), or about assigned work an idle agent never started.
- **Two tries, then it stops.** After two reminders it marks the task as needing you
  and reports it, so nothing loops. It leaves paused agents, a paused company, tasks
  being worked on right now and old abandoned work alone, and does at most six things
  per pass.
- **Optional gateway restart.** If you allow it, and only on machines you already
  granted with `scripts/agent-ssh.sh`, it restarts the agent's gateway before the
  second reminder. Never while that agent is working, and at most once in six hours.
- **Check now (changes nothing)** shows what it would do before you turn it on.
- It runs as a normal n8n workflow, *Agent OS: stuck-agent watch*, so you can add
  your own email, Telegram or Slack alert after its last step. The checking itself
  stays in the connectors service; the workflow holds no Paperclip key.

## [0.28.0] — 2026-11-14 — Ready for first testers

**First run**
- **Link my team from the dashboard.** After creating the Paperclip owner account,
  press *Link my team* on the Orchestration page; no terminal needed. The server
  carries the request out within a minute (`scripts/host-requests.sh`).
- Agents and Tasks no longer show an error and "Loading…" before the team is
  linked; they point to the Orchestration page.
- The installer ends with the three things left to do (team, automations, backups).
- The Overview heading uses your business name.

**Installer**
- **Smaller servers allowed:** 8 GB RAM / 2 cores / 40 GB is the minimum; 16 GB / 4
  cores / 80 GB is recommended (warns below that, used to refuse below 16 GB).
- Long-term memory can be skipped at the prompt (it needs an OpenAI-compatible key);
  leaving the key empty no longer aborts the install.
- An install that failed partway is **resumed** by re-running the one-line command.
- `--profiles` without `memory` no longer asks for a memory key. An empty Cloudflare
  token is not accepted. Names are limited to safe characters. Default agent name is
  `assistant`. The automations timezone follows the server (existing installs keep
  the one they had).
- `--yes` is documented as what it is: it skips confirmations, not the questions.

**Updates, reboots and restore**
- The updater **backs up first**, follows a rewritten release history, installs any
  missing scheduled jobs, and says plainly if it stopped partway.
- The watchdog stands down during an update or restore, and Paperclip and n8n get
  five minutes to start before they count as unhealthy (slow disks, hard power-offs).
- **Restore onto a new server:** the memory database password and the automations
  encryption key are reconciled with the restored settings, a failed load is no
  longer reported as success, and the remaining manual steps are listed at the end.
- Backups: a "Back up now" pressed during a running backup is no longer lost; a
  failed n8n export is reported.

**Docs**
- README: "Before you start", what leaves your server, reporting a problem,
  uninstalling, client-hosted installs, current layout and status. Runbook: reboot test.

## [0.27.4] — 2026-11-14 — Security fixes from the pre-launch review

- **Backups: the pasted storage config could run a program.** The "OneDrive or other"
  option accepted any rclone setting, including ones that execute a command or point
  back at the server's own disk. It now accepts only plain cloud-storage types and
  ordinary `name = value` options. Update before giving anyone else a dashboard login.
- State-changing requests that a browser marks as coming from another website are
  refused.
- Three agent routes now validate the agent id like the rest.

## [0.27.3] — 2026-11-14 — Create Agent works when hires need approval

- Creating an agent from the Orchestration page failed with "Direct agent creation
  requires board approval" on companies that have that Paperclip setting on. The
  dashboard now files the hire and approves it in the same step, since the person
  pressing Create is the owner. The approval is recorded in Paperclip with a note.
- Pressing Create again after a failed attempt no longer trips over the Hermes
  profile the first attempt already made.

## [0.27.2] — 2026-11-14 — Backup uploads that survive rate limits

- A first real upload to Google Drive was refused with `rateLimitExceeded`. Uploads
  gave up too quickly: they now pace their requests, back off and retry several times.
- **A failed upload is retried automatically** about every 30 minutes (up to 12
  times) without making a new backup. To send it again right away:
  `sudo ./scripts/backup.sh --retry-upload`.
- Google Drive can be connected with **your own Google client ID**, which has its own
  request allowance instead of sharing rclone's. Optional, on the Backups page.
- Rate-limit errors are explained in plain words on the page.

## [0.27.1] — 2026-11-14 — Clearer Google Drive steps

- The Backups page now walks through connecting Google Drive step by step, including
  how to install rclone on Windows and Mac and exactly which part of its output to
  paste. The runbook also says how to install `age` for the second key.

## [0.27.0] — 2026-11-14 — Full backups: encrypted, off-site, restorable

- **The nightly backup now covers the whole system**, not just agent memory: the team
  database and its files and keys, agent memory, automations, dashboard connections,
  Hermes profiles and skills, and settings. One file per night in `backups/`.
- **Encryption with a recovery kit.** Create the kit on the new **Backups** page
  (under Connections), download it once, and the server deletes its copy. An optional
  **second key** lets whoever manages the install restore it if the owner loses the
  kit; the server only ever holds public keys.
- **Off-site copy** to Google Drive, any S3-compatible storage, or anything rclone
  supports (OneDrive, SharePoint, Dropbox). The connection is tested before it is
  saved, and a backup is only uploaded once it is encrypted.
- **`scripts/restore.sh`** opens a backup with either key, checks every part against
  fingerprints recorded at backup time, and with `--apply` restores it. Reloading the
  team database is still a manual step (see the runbook).
- **The Overview shows what the last backup actually did** (off-site copy, this
  server only, failed, or how old) instead of the fixed text "Memory backup · nightly".
- **Back up now** button, adjustable retention, and an optional backup step in the
  installer. Operators can pre-set their key: `OPERATOR_BACKUP_PUBKEY=age1... ./install.sh`.
- `age` and `rclone` ship inside the connectors image, so the host still needs only Docker.

## [0.26.3] — 2026-11-14 — Readable dropdowns on the Agents page

- The Agents page set its own dark text colour on dropdown options, which overrode
  the dashboard-wide rule and gave dark text on a dark list (role, reports to,
  provider and model). The page now uses the shared rule: light text on a dark list,
  with the highlighted option in the accent colour.

## [0.26.2] — 2026-11-14 — agent-ssh fixes

- `scripts/agent-ssh.sh add` now finds the `hermes` command when it is not on the
  path, by reading where the machine's own gateway service starts it from, and
  remembers that location for model changes. It prints the Hermes version it found.
- The "can this server restart the gateway" check now asks `sudo` about the exact
  restart command. The earlier check used a dry-run variant that a narrowly scoped
  sudoers rule (the one the script itself recommends) does not match, so it kept
  reporting "no" after the rule was added.

## [0.26.1] — 2026-11-14 — Usage cards follow your agents

- The Usage page now shows a card for **every AI provider at least one agent is
  on**, as reported by each agent's own Hermes, and lists those agents and their
  models on it. Put an agent on a new provider and its card appears after the next
  model check (every 30 minutes), with nothing to configure.
- Related provider names share a card (for example `minimax` and `minimax-oauth`).
- Providers without a usage connection in this version say so plainly instead of
  showing figures. MiniMax M Plan remains the one with live numbers.

## [0.26.0] — 2026-11-14 — AI plan usage

- **New Usage page** (under *Your team*): how much of an AI provider plan the team
  has used, what is left and when it resets, read live from the provider.
- **MiniMax M Plan (Token Plan)** is supported first: the rolling 5-hour window and
  the weekly window, each with percent left, time to reset, and a projection at the
  window's average pace that warns when the plan is on course to run out before it
  resets. Field meanings were checked against a live response and the provider's
  own usage page; only the percent and time fields are used, because the count
  fields can be zero on real plans.
- With a monthly price entered, the page shows an approximate cost per agent run
  from Paperclip's 14-day record.
- The plan key is typed in by the owner, checked with the provider before it is
  saved, stored encrypted on the server and never returned. Results are cached for
  a minute.
- **Overview** gains a tile for the plan's weekly allowance, highlighted when it is
  low or on pace to run out.
- OpenAI and Anthropic usage (spend against a budget, via their admin usage APIs)
  is planned and not in this release.

## [0.25.0] — 2026-11-14 — Tasks page on large boards, activity tiles

- **Tasks page now shows current work on boards with thousands of tasks.** It used
  to take an arbitrary first 50 tasks, so on a large board "Working" could be empty
  while agents were busy. It now asks Paperclip for tasks in progress, tasks waiting
  on the owner, queued tasks and the most recently finished, newest first.
- Tasks with an agent run in flight are marked **Running now** and listed first;
  other in-progress tasks read **In progress**. Filter buttons show counts. Task
  keys use Paperclip's identifier (for example `ABC-123`).
- **Overview: two new tiles**, from Paperclip: agent runs over the last 14 days
  (succeeded, failed, today) and tasks in progress (with total open). The chat
  session, token and spend tiles are labelled "this server only" when the team is
  managed by Paperclip, because they never included agents on other machines.

## [0.24.0] — 2026-11-14 — Change an agent's model from the dashboard

- **Agents page: Change model.** For an agent on its own Linux machine, pick a
  provider and model and the server applies it there: it backs up that machine's
  Hermes config, sets the model with Hermes' own `config set` command, restarts the
  gateway, and checks the gateway comes back reporting the new model. If it does
  not, the previous config is restored and the gateway restarted again.
- The choices offered are the providers that machine already holds a key for and
  the models it lists for each, as reported by its gateway. Nothing else is
  accepted. To use a new provider, add its key on the machine first.
- A change is refused while the agent is working on a task (the restart would
  interrupt it).
- New `scripts/agent-ssh.sh add <user>@<host>`: creates this server's SSH key
  (root only, in `data/agent-ssh/`), installs it on the machine, and records the
  gateway service and whether it can be restarted without a password. Where it
  cannot, it prints a one-line sudoers rule limited to that restart. `list` and
  `remove` are also available. The connectors image now includes an SSH client and
  mounts that folder read-only.
- Agents on this server keep using *Local models*; Windows machines are not
  supported by this path yet.

## [0.23.0] — 2026-11-14 — Each agent's real model

- **Agents page shows the model and provider each agent is actually configured
  to use**, as reported by that agent's own Hermes gateway, with the Hermes version
  and when it was last checked. Agents on other machines are included.
- New `scripts/agent-models.sh` (run by `update.sh`, then every 30 minutes from
  cron). The check runs inside the Paperclip container: each gateway's key is read
  in place from Paperclip's encrypted secret store, used for one read-only request,
  and never printed, copied out or stored elsewhere. A key is only sent over HTTPS,
  or over plain HTTP to a gateway on the same Docker network or loopback. Only model
  names reach the dashboard.
- When a gateway cannot be asked, the page says why (unreachable, key refused, not
  HTTPS, or a Hermes version that does not report its model) instead of guessing.
- Hermes' built-in Models page is now labelled **Local models** (Advanced). It only
  ever described the Hermes on this server.

## [0.22.0] — 2026-11-14 — Agents page

- **New Agents page** under *Your team*: every agent Paperclip manages, wherever it
  runs, with its status, title and where it runs. Open one to edit name, title,
  role, who it reports to, what it does and its main instructions, or to pause and
  resume it. Changes are saved to Paperclip and used from the agent's next task.
- Instructions are read from and saved to the agent's main instruction file when
  it has one; Paperclip refuses the save if the file changed since it was loaded.
  Agents created from this dashboard keep their inline instructions.
- An agent that runs on this server cannot be renamed here (its name links it to
  its Hermes profile).
- Hermes' built-in Profiles page is now labelled **Hermes profiles** (Advanced). It
  only ever listed profiles on this server, which is why agents on other machines
  never appeared there.
- Gateway address, keys, budgets, extra instruction files and run history stay in
  Paperclip.

## [0.21.1] — 2026-11-14 — Documentation

- README, runbook and architecture updated for the team chart and task replies.
- New runbook §12, **Agents on their own machines**: what Paperclip needs to manage
  an agent whose Hermes gateway runs elsewhere (HTTPS gateway address, gateway key
  as a secret, report-back address, a Paperclip key on the agent's machine), how to
  check it, moving agents from another Paperclip, and Windows agents.
- Troubleshooting: dashboard showing the wrong company (`PAPERCLIP_COMPANY_ID`),
  tasks stuck "queued" while an agent's connection check fails, and Cloudflare
  returning 403 to Python scripts that use the default request signature.

## [0.21.0] — 2026-11-14 — Answer tasks from the dashboard

- **Tasks: reply, reopen, mark done and cancel without opening Paperclip.** A reply
  is posted to the task as the owner and Paperclip wakes the assigned agent to
  read it. Replying on a finished or cancelled task reopens it. Cancelling takes
  two clicks. The task's original request is now shown above the conversation.
- New endpoints `POST /orchestration/tasks/{key}/reply` and `/status` (owner
  session only; refused when the install is connected to an external Paperclip in
  read-only mode). Task keys are validated before they reach Paperclip.
- Approvals, full history and file downloads still open in Paperclip.

## [0.20.0] — 2026-11-14 — Team chart

- **Orchestration: team chart.** A new panel draws who reports to whom from
  Paperclip's own reporting lines, with each agent's title and live status
  (working, ready, needs attention, paused). It refreshes with the rest of the
  tab every 30 seconds, so agents added, removed or re-parented in Paperclip or
  from this dashboard appear without a reload. A manager with more than four
  direct reports gets them wrapped in rows instead of one very wide line; agents
  with no manager sit at the top; a reporting loop is shown, not hidden.
- `/orchestration/overview` now returns each agent's `title` and `reports_to`.

## [0.19.0] — 2026-11-12 — Turn workflows on and off from the dashboard

- **Automations: Turn on / Turn off per workflow.** Turning one on takes two clicks
  (it can send email, post or publish); turning off is immediate. n8n's own reason
  is shown if it refuses (no trigger, missing credential, retired step). This is an
  owner action in the dashboard; agents still have no way to activate a workflow.
- Workflow list now loads every workflow (it stopped at 100), sorts active first,
  marks archived ones, and gains a filter box for long lists.
- **Overview "managed" card no longer carries built-in names or dates.** It shows
  `OPERATOR_NAME` / `SUPPORT_CONTACT` from `.env` when set and nothing otherwise;
  the non-functional "Request a change" button is gone.
- Docs and examples use neutral hostnames and addresses (`example.com`,
  documentation IP ranges) throughout.

## [0.18.3] — 2026-11-12 — Documentation refresh

- README, runbook and architecture brought up to date with everything through
  0.18: chat tools and routing, agent templates, business profile, fixed sidebar,
  tunnel hostnames, one-step Paperclip connect, memory plugin, pinned versions and
  prebuilt images, current status and limitations.
- Removed the n8n workflow import script added in 0.18.2; it is not part of the
  product.

## [0.18.1] — 2026-11-12 — One-step Paperclip connect

- `scripts/paperclip-connect.sh` links the dashboard to Paperclip: it issues a
  board key for the owner account and stores it in the dashboard's encrypted key
  store without ever displaying it. The dashboard used to tell you to create a
  board key under Paperclip's Settings, but this Paperclip version has no such
  screen. The key does not expire (Paperclip's default is 30 days).
- Orchestration's connect steps and error message now point at the script.

## [0.18.0] — 2026-11-12 — Hermes and n8n pinned

- Hermes and n8n are now pinned by image digest to the builds verified on a
  clean install: **Hermes Agent v0.23.1 (2026.9.24)** and **n8n 2.47.5**. New
  installs no longer take whatever `latest` is that day. (Two boxes installed days
  apart had already drifted from Hermes 0.22.7 to 0.23.1.)
- `HERMES_TAG` / `N8N_TAG` in `.env` are no longer used; override with
  `HERMES_IMAGE` / `N8N_IMAGE` if a box must differ.
- Updating an older box moves it to these versions.

## [0.17.2] — 2026-11-12 — One-step hostnames

- `scripts/set-hostnames.sh <dashboard-hostname>` writes all the tunnel hostname
  settings (Paperclip and n8n public URLs, allowed hosts, n8n proxy settings) and
  applies them, replacing seven hand-edited `.env` lines.
- `/orchestration/company` returns a clear "not connected" instead of a 500 on a
  box where Paperclip has not been connected yet.

## [0.17.1] — 2026-11-12 — Memory plugin fixes from the first clean install

- Memory plugin install no longer fails with a permission error: the plugins
  directory is handed to the user Hermes actually runs as (the image drops root
  even with `--user root`). `scripts/install-memory-plugin.sh` repairs an
  existing box.
- Hermes now gets a placeholder `HONCHO_API_KEY`. The plugin reported "not
  available" without one, although the self-hosted memory service does not use it.
- Installer: closing message is tunnel-aware; the memory-provider prompt only
  accepts 1 or 2 and warns if a key was pasted there.

## [0.17.0] — 2026-11-12 — Sidebar: fixed, grouped, no reloads

- **The sidebar no longer reshuffles.** Each plugin used to inject its own copy of
  its link whenever it happened to load, so the order changed between pages, the
  list flashed Hermes' stock order first, and every click on one of those copies
  reloaded the whole app. `brand/nav.js` is now the only thing that arranges the
  sidebar. It uses Hermes' own links (in-app navigation, working highlight) and
  sets a fixed order with CSS, so nothing moves.
- **Grouped:** Overview, Chat · *Your team*: Tasks, Orchestration, Automations ·
  *Connections*: Bookings, Mailboxes · *Advanced* (collapsed by default,
  remembered per browser, opens automatically when you are on one of its pages):
  Agents, Models, Skills, MCP, Plugins, Scheduled Jobs, Sessions, Files, Channels,
  Webhooks, Pairing, Keys, Config, System, Logs, Kanban, Achievements, Docs.
- Duplicate entries and Hermes' "Plugins" list title are hidden. The stock list is
  hidden until arranged (revealed after 2.5s regardless, if the script fails).
- Overview navigates in-app instead of reloading.

## [0.16.0] — 2026-11-12 — Supply chain: prebuilt images, version pins

Protects new installs from upstream repos changing or disappearing.

- **Prebuilt Paperclip and Honcho images.** `.github/workflows/images.yml` builds
  both from their pinned commits (unmodified) and publishes them to
  `ghcr.io/ajr1303/agent-os-paperclip` / `agent-os-honcho`. Install and update
  pull these first and only build locally if the pull fails.
- **Pin hooks for Hermes and n8n:** `HERMES_IMAGE` / `N8N_IMAGE` (accept a
  digest). `scripts/show-versions.sh` prints the exact images a tested box is
  running, as pin lines.
- `THIRD_PARTY_NOTICES.md` records each upstream project, its license and how it
  is used. n8n is pulled from its official registry and not redistributed.
- CI checks the workflow's refs match the commits pinned in `docker-compose.yml`.

## [0.15.0] — 2026-11-11 — Agents close their own tasks; business profile

- **Tasks finish properly.** Agents had no way to mark a task done, so delivered
  work showed as "blocked" and Paperclip re-ran the agent to "recover" it. New
  tools `complete_task` and `need_owner_input` (agent_os) let the assigned agent
  close its task or park it waiting on the owner. Connectors checks the caller's
  Agent ID against the task's assignee before changing anything.
- **Working rules on every agent.** A short footer is appended to each agent's
  instructions on create/edit (finish with `complete_task`, ask with
  `need_owner_input`, no placeholders, don't assign tasks to other agents). It is
  hidden when editing. Existing agents pick it up the next time they are saved.
- **About your business.** New panel in Orchestration (name + free text). Agents
  read it with `get_business_profile`, and it is attached to every task created
  from chat, so output stops coming back with "[Company Name]".
- Note: Paperclip-run agents all execute through the one Hermes gateway on the
  default profile, so every agent sees the same `agent_os` tools. The per-profile
  n8n subset from 0.14.0 only applies to chatting with a profile directly.

## [0.14.1] — 2026-11-11 — Routing fixes from first live test

- Recurring requests now go to **n8n, not Hermes scheduled jobs**. The first live
  test offered `cronjob_manage` for a daily lead summary; a scheduled job runs the
  model on every run. The tool descriptions (always in context) and the skill now
  say so explicitly.
- "I need someone to handle X" is treated as a **role** (hiring review), even when
  X happens on a schedule. Payroll was routed to a workflow build.
- **Money never moves on its own**: workflows and agents may prepare and remind;
  payments, payroll runs, refunds and transfers stay with the owner.

## [0.14.0] — 2026-11-11 — Chat tools: delegation + workflows from chat

The chat agent can now run the business instead of doing every job itself.

- **Chat tools (MCP).** Connectors serves an MCP endpoint (`/mcp`) that Hermes
  loads as the `agent_os` server. Tools: `list_agents`, `assign_task`,
  `list_tasks`, `task_status`, `request_hiring_review`, `list_workflows`,
  `workflow_failures`, `failed_run_detail`, `get_workflow`, `create_workflow`,
  `update_workflow`, `request_activation`.
- **Routing skill** (`skills/agent-os/running-the-business`): answer quick
  questions; repeatable work becomes an n8n workflow (preferred, no AI usage per
  run); judgment work goes to the matching agent; no matching agent sends the
  CEO a hiring review that proposes, never hires.
- **Approval is enforced in code, not in the prompt.** Workflows are always
  created inactive; there is no activate tool. Agents file an activation request
  and the owner approves it under **Waiting for your approval** in Automations
  (`/automations/requests`). Live workflows cannot be edited through the tools.
  Task creation is rate-limited (`CHAT_TASKS_PER_HOUR`, default 20). Against an
  external Paperclip the delegation tools are read-only.
- **Internal only.** Bearer token (`CHAT_TOOLS_TOKEN`, generated on update), and
  `/api/connectors/mcp` returns 404 on the public proxy.
- `scripts/sync-chat-tools.sh` writes the MCP entry into the Hermes config
  (backup kept as `config.yaml.pre-agent-os-tools`) and installs the skill; run
  by install and update. Agent profiles whose name contains "automation" or
  "n8n" (or listed in `N8N_TOOLS_PROFILES`) get the n8n-only subset
  (`/mcp/agent`).

## [0.13.0] — 2026-11-11 — Agent templates

- **Start from a template** in Orchestration → Create agent. Nine starter agents
  fill in the name, role and instructions (all editable before creating):
  Automation Engineer (n8n builds/fixes), Front Desk, Lead Qualifier, Customer
  Support, Social Media Manager, Review & Reputation, Bookkeeping Assistant,
  IT Helpdesk, and CEO (runs the hiring review for requests no agent covers).
- Templates live in `connectors/agent_templates.json`, served by
  `GET /orchestration/agent-templates`. Every template is approval-first: agents
  draft and propose; the owner approves sends, publishes, activations and hires.

## [0.12.4] — 2026-11-11 — Paperclip password reset

- New `scripts/paperclip-reset-password.sh`. Paperclip has no "forgot password"
  flow, so this lists the accounts, takes the new password at a hidden prompt, and
  writes a Better Auth-compatible scrypt hash for that user (and signs out their old
  sessions). The password never touches argv, env, history, or disk.

## [0.12.3] — 2026-11-11 — Clear per-agent budget caps too

- Turning the company cap off (`POST /orchestration/budget {budget_cents:0}`, the
  "Turn off cap & resume" button) now also clears **per-agent** caps and resumes
  agents held with `pauseReason: budget`. Per-agent caps are blind to Hermes cost
  the same way and kept agents paused after the company resumed (a manual resume
  clears manual holds only, not budget holds).
- `GET /orchestration/budget` now lists every active cap (company + agent).

## [0.12.2] — 2026-11-11 — Paperclip dollar budget off by default

- **Root cause of "company paused by budget" at $0 spent:** Paperclip's hard-stop
  fails closed on usage it can't price, and Hermes-gateway runs report tokens but
  usually no dollar cost. So the $100 cap paused the company as soon as it existed
  while being blind to real spend.
- `COMPANY_BUDGET_CENTS` now defaults to **0 (off)**. Spend protection is the run
  fast-stop (`RUN_MAX_ATTEMPTS`) plus a hard limit at the LLM provider.
- New `POST /orchestration/budget {budget_cents}` (0 = off). When the company is
  budget-paused, the Orchestration banner offers **Turn off cap & resume**.
- Runbook §9 "Spend protection" documents the model.

## [0.12.1] — 2026-11-11 — Company resume + full invite prompt

- **Company-level pause/resume.** Agents were stuck because the whole Paperclip
  company was paused (agent pause reason `company_paused`), which agent-level
  resume can't override. New `GET /orchestration/company` and
  `POST /orchestration/company/resume|pause`; the Orchestration page shows a
  banner explaining why the company is paused (budget hard-stop vs manual) with a
  Resume company button.
- **Invite prompt is now the full paste-ready prompt.** Paperclip's endpoint only
  returns the onboarding URL (its UI builds the prompt client-side); connectors now
  builds the equivalent prompt (onboarding URL, health check, join flow,
  Hermes/OpenClaw gateway notes, optional note). Errors clearly if
  PAPERCLIP_PUBLIC_URL isn't a reachable URL.
- Brand assets (`/sct-brand/`) are served `no-cache` so branding/version updates
  appear without a hard refresh.

## [0.12.0] — 2026-11-11 — Agent controls, invite, branding

- **Pause / Resume agents from the dashboard.** New connectors endpoints
  `POST /orchestration/agents/{id}/pause|resume` (board key) and a button on each
  agent row. Paused agents show an amber chip. Agent detail now includes
  `status` + `pauseReason`.
- **Invite an agent.** The Create panel has a second tab that generates
  Paperclip's invite prompt (`/openclaw/invite-prompt`) — copy-paste text an
  external agent (Hermes, OpenClaw, Claude…) reads to request to join; approve it
  under Waiting on you. Single-use, expires in 72h, links use the tunnel URL.
- **Readable dropdowns everywhere.** Global `sct.css` (injected by the proxy) sets
  `color-scheme: dark` and option colors, fixing light-on-white option lists.
- **Suburban Cyber favicon.** SC monogram (SVG at `/favicon.ico`, PNG + apple-touch
  icons) in the logo's sampled brand colors.
- **Footer rebrand.** "v0.22.7 · Nous Research" becomes "agent os v<version> ·
  Suburban Cyber", with a "Powered by Hermes Agent · Nous Research (MIT)" credit on
  hover. Version comes from `VERSION` via the generated `links.js`.
- Path IDs sent to Paperclip are validated on the new endpoints.

## [0.11.1] — 2026-11-11 — Honcho install fixes + docs

- **Honcho image no longer pull-fails.** `honcho-deriver` now declares the same
  build context as `honcho-api`, so `docker compose up` builds/reuses the local
  `agent-os/honcho` image instead of trying to pull it ("pull access denied …
  repository does not exist").
- **Honcho plugin install fixed.** `hermes plugins install honcho` now runs
  `--user root` so it can write the bind-mounted, root-owned `/opt/data/plugins`
  (was failing with `PermissionError: [Errno 13]`).
- **Docs:** new `docs/RUNBOOK.md` (deployment + per-client Cloudflare Tunnel
  checklist; Secure Boot stays on, no LAN-mode advice). Refreshed
  `docs/ARCHITECTURE.md` (real stack: proxy, connectors, gateway-tls, cloudflared,
  Paperclip, n8n, 7 plugins). README points at the runbook; memory-default note fixed.

## [0.11.0] — 2026-11-11 — Tunnel hostnames for Paperclip & n8n

Makes the "Open Paperclip" / "Open builder" buttons work through the tunnel, and
configures n8n to sit correctly behind an HTTPS reverse proxy.

- **Dashboard buttons now use configured public URLs.** `sync-branding.sh`
  generates `/sct-brand/links.js` (`window.__SCT_LINKS__`) from
  `PAPERCLIP_PUBLIC_URL` / `N8N_PUBLIC_URL`; the orchestration, automations, and
  tasks plugins use those for the open-in-new-tab links, falling back to the old
  `host:3100` / `host:5678` guess when unset.
- **n8n reverse-proxy settings parameterized:** `N8N_PROTOCOL`, `N8N_HOST`,
  `N8N_SECURE_COOKIE`, `N8N_PROXY_HOPS`, and `WEBHOOK_URL`/`N8N_EDITOR_BASE_URL`
  (from `N8N_PUBLIC_URL`). Defaults unchanged for LAN/local; set them for a tunnel.
- **cloudflared default bumped** 2024.12.2 → 2026.7.3 (the old pin was flagged
  "unsupported" by Cloudflare). Override with `CLOUDFLARED_TAG`.

Per-client naming note: one-level hostnames (e.g. `agent-os-paperclip.example.com`)
are covered by free Universal SSL; nested (`x.agent-os.example.com`) needs ACM.

## [0.10.0] — 2026-11-11 — Access methods

Reworks how a box is reached, secure by default, with a pluggable access method.
The product stays neutral — a self-hoster picks their own method; the managed
service is just the Cloudflare option operated on the client's behalf.

- **n8n and Paperclip now bind to loopback only** (`INTERNAL_BIND`, default
  `127.0.0.1`), decoupled from `DASHBOARD_BIND`. They are never published on the
  LAN, closing the "first visitor on the network claims the owner account" window.
- **Installer access menu:** `1) this machine / SSH tunnel` (default), `2) Cloudflare
  Tunnel` (collects a tunnel token), `3) direct LAN/public HTTP` (flagged not
  recommended). Writes `ACCESS_MODE`, `INTERNAL_BIND`, and `CLOUDFLARE_TUNNEL_TOKEN`.
- **`cloudflared` service** (compose profile `tunnel`): dials out to Cloudflare, no
  inbound ports, free TLS, hostname→service routing configured in Cloudflare Zero
  Trust. Works for any operator with their own Cloudflare account.
- README access-methods section rewritten; CI validates the `tunnel` profile.

Not yet done (next): tunnel hostnames for n8n/Paperclip and the dashboard's
"Open builder" links when tunneled; per-client tunnel automation; Tailscale path.

## [0.9.1] — 2026-11-10 — Security batch (pre-client-install blockers)

Addresses the "Immediate" items from the code & security review. All four were
validated live on the test box after deploy.

- **F-15 — Unauthenticated API docs disabled.** `FastAPI(docs_url=None,
  redoc_url=None, openapi_url=None)`. `/api/connectors/docs`, `/redoc`, and
  `/openapi.json` now return 404 instead of handing an attacker the API inventory.
- **F-31 — `HONCHO_DB_PASSWORD` is required.** Replaced the `${…:-unset}` literal
  fallback with `${…:?}`, so the Postgres volume can never initialise with a
  predictable password on a hand-edited or partially-restored `.env`.
- **F-10 — Installer no longer overwrites an existing `.env`.** `write_env()`
  detects an existing install, backs up `.env`, keeps every secret, and only
  refreshes dirs/branding. `get.sh` routes installs that already have a `.env` to
  `update.sh`. Prevents bricking Postgres / n8n / Fernet-encrypted connector
  credentials when the bootstrap one-liner is re-run.
- **F-03 — Chat renderer XSS fixed.** `esc()` now escapes `"` and `'`, and the
  markdown link rule validates each URL with `new URL()` (http/https only) and
  re-escapes the href. A crafted markdown link can no longer break out of the
  `href` attribute to inject event handlers.
- **CI:** completed the `docker compose config` env stub (all required secrets)
  and now validates the memory/automation/control-plane profiles together.

## [0.9.0] — 2026-11-10 — Per-task run fast-stop

- Per-task fast-stop at the TLS gateway: an nginx `auth_request` meters run
  creation (`POST /v1/runs`) per stable session key via connectors
  `/gateway/authorize`, backed by a persistent `run_budget` ledger. Over
  `RUN_MAX_ATTEMPTS` (default 6) the run is denied with a terminal status, so a
  looping task halts in seconds instead of burning spend. Status/events/stop
  always pass. Fails open on any ledger error.
- Tasks page shows a "halted" banner with a per-task **Release** button
  (`/gateway/blocked`, `/gateway/unblock`). The authorize endpoint is firewalled
  off the public proxy.
- `update.sh` now restarts `gateway-tls` so bind-mounted gateway config changes
  take effect on update.

## [0.8.0] — 2026-11-10 — Spend guardrail (dollar ceiling)

- Wired Paperclip's native budget hard-stop: a company-wide monthly ceiling
  (`COMPANY_BUDGET_CENTS`, default $100) is set idempotently on agent creation and
  auto-pauses on overspend. Optional per-agent cap (`AGENT_BUDGET_CENTS`).
  `/orchestration/budget` surfaces cap + spend for the dashboard.
