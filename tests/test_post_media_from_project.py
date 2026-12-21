"""A picture or video the owner keeps in a project can go on a social post.

The owner uploads their own videos to a project and asks the social agent to schedule them. The
post tool used to take only files made or attached in Chat, or a public link, so those drafts came
back with no video. Now draft_social_post takes project_file: the file's name in the project.

Checks:
  - an MP4 and a PNG in a project are handed to the posting service and land on the draft,
  - a carousel may mix project files in with images entries written as project:<file name>,
  - a note, a document and a file that only looks like an MP4 by its name are refused in plain words,
  - a file name that matches nothing, or more than one file, is refused and lists the files,
  - project_file together with image_url or video_job is refused,
  - get_project tells the agent which files can go on a post.

Run:  python3 tests/test_post_media_from_project.py     (needs connectors/requirements.txt installed)"""
import json, os, sys, tempfile
from contextlib import closing
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'connectors'))
import app as A

UP = []


def upload(name, raw, ctype):
    UP.append((name, len(raw), ctype))
    return {"id": "m%d" % len(UP), "path": "https://social.example.com/uploads/" + name}


A._soc_upload_bytes = upload
A._soc_accounts = lambda: [{"id": "a1", "name": "Your Business", "platform": "linkedin", "handle": "yourbusiness"},
                           {"id": "a2", "name": "Your Business", "platform": "instagram", "handle": "yourbusiness"}]

MP4 = b"\x00\x00\x00\x20ftypisom" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
now = A._now().isoformat()
with closing(A._proj_db()) as con:
    pid = con.execute("INSERT INTO projects(name, created_at, updated_at) VALUES('How-to video series', ?, ?)", (now, now)).lastrowid
    con.commit()
A._proj_add_file(pid, "how-to-01.mp4", MP4, "video/mp4", "You")
A._proj_add_file(pid, "how-to-01-vertical.mp4", MP4, "video/mp4", "You")
A._proj_add_file(pid, "cover.png", PNG, "image/png", "You")
A._proj_add_file(pid, "posts.txt", b"the post text", "text/plain", "You")
A._proj_add_file(pid, "fake.mp4", b"this is not a video", "video/mp4", "You")
A._proj_add_file(pid, "Rules", b"use the text as written", "text/plain", "You", kind="note", text="use the text as written")

fails = []


def check(what, ok):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        fails.append(what)


def refused(what, args, words):
    try:
        A.t_draft_social_post(args)
    except A.ToolError as e:
        check(what + " -> refused: " + str(e)[:90], all(w.lower() in str(e).lower() for w in words))
        return
    check(what + " -> refused", False)


def draft_media(rid):
    with closing(A.get_db()) as con:
        cols = [r[1] for r in con.execute("PRAGMA table_info(social_posts)")]
        row = dict(zip(cols, con.execute("SELECT * FROM social_posts WHERE id=?", (rid,)).fetchone()))
    return json.dumps(row, default=str)


# a video by its exact name
r = json.loads(A.t_draft_social_post({"text": "Video 1", "accounts": ["linkedin"], "project_file": "how-to-01.mp4",
                                      "project": "How-to video series", "why": "series"}))
check("an MP4 in a project is uploaded for the post", r.get("ok") and UP[-1] == ("project-1.mp4", len(MP4), "video/mp4"))
check("the draft carries the uploaded video", "postiz:m1|https://social.example.com/uploads/project-1.mp4" in draft_media(r["draft"]))

# a picture; the only project, so no project name needed
r = json.loads(A.t_draft_social_post({"text": "Cover", "accounts": ["instagram"], "project_file": "cover.png"}))
check("a PNG in a project is uploaded as a picture", r.get("ok") and UP[-1][0].endswith(".png") and UP[-1][2] == "image/png")

# a carousel that mixes in a project picture
n = len(UP)
r = json.loads(A.t_draft_social_post({"text": "Two", "accounts": ["instagram"], "images": ["project:cover.png", "https://example.com/a.jpg"]}))
check("a carousel takes project:<file name> entries", r.get("ok") and len(UP) == n + 1 and "https://example.com/a.jpg" in draft_media(r["draft"]))

refused("a note", {"text": "x", "accounts": ["linkedin"], "project_file": "Rules"}, ["note"])
refused("a document", {"text": "x", "accounts": ["linkedin"], "project_file": "posts.txt"}, ["not a PNG", "MP4"])
refused("a file that is an MP4 only by name", {"text": "x", "accounts": ["linkedin"], "project_file": "fake.mp4"}, ["not a PNG"])
refused("a name that matches nothing", {"text": "x", "accounts": ["linkedin"], "project_file": "nope.mp4"}, ["No file matches", "cover.png"])
refused("a name that matches two files", {"text": "x", "accounts": ["linkedin"], "project_file": "how-to-01"}, ["More than one"])
refused("project_file with image_url", {"text": "x", "accounts": ["linkedin"], "project_file": "cover.png", "image_url": "4"}, ["one of"])
refused("an unknown project", {"text": "x", "accounts": ["linkedin"], "project_file": "cover.png", "project": "Other"}, ["No project matches"])

g = A.t_get_project({"project": "How-to video series"})
check("get_project says the videos can go on a post", g.count("can go on a social post") == 3 and "posts.txt | file" in g)

print("\n%d failed" % len(fails) if fails else "\nall passed")
sys.exit(1 if fails else 0)
