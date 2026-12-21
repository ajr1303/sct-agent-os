""""About your business" holds what the owner wrote, all of it, or says plainly that it cannot.

An owner pasted about 11,000 characters and 4,000 were kept, with nothing said. Checks:
  - 11,000 and 40,000 characters save and come back whole,
  - one character over is refused with the numbers in the message, and what was saved before stays,
  - an agent asking for the profile gets all of it,
  - a task carries the opening and a pointer to the rest (so long profiles do not bloat every task),
    cut at the end of a line or sentence; a short profile rides along whole with no pointer,
  - the page is told the limit, and no longer cuts the text itself.

Run:  python3 tests/test_business_profile_size.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d)
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '..', 'connectors'))
import app as A
from fastapi import HTTPException

def save(name, about):
    return A.put_business(A.BusinessProfile(name=name, about=about), _auth=True)

para = "We are a wellness studio. Sessions are sixty or ninety minutes, booked online. Our tone is warm and plain.\n"
long = (para * 200)[:11000].strip()
assert save("Studio", long)["about"] == long and A.get_business(_auth=True)["about"] == long
full = ("x" * 79 + "\n") * 500
full = full.strip() + "y" * (A.BUSINESS_ABOUT_MAX - len(full.strip()))
assert len(full) == A.BUSINESS_ABOUT_MAX and save("Studio", full)["about"] == full
print("1 11,000 and %s characters save and come back whole" % format(A.BUSINESS_ABOUT_MAX, ","))

try:
    save("Studio", full + "z"); raise SystemExit("one character over the limit was accepted")
except HTTPException as e:
    assert e.status_code == 400 and "40,001" in e.detail and "40,000" in e.detail and "Nothing was saved" in e.detail, e.detail
assert A.get_business(_auth=True)["about"] == full
print("2 one over is refused with both numbers, and the earlier text is untouched")

save("Studio", long)
got = A.t_get_business_profile({})
assert long in got and got.startswith("Business name: Studio"), len(got)
print("3 an agent asking for the profile gets all %s characters" % format(len(long), ","))

t = A._business_for_task()
head, note = t.split("\n[This is the start", 1)
assert len(head) <= A.BUSINESS_IN_TASK and len(head) > A.BUSINESS_IN_TASK * 0.6, len(head)
assert head.endswith(".") and "get_business_profile" in note, (head[-30:], note)
assert long.startswith(head.split("\n", 1)[1])
save("Studio", "Short and sweet.")
assert A._business_for_task() == "Business name: Studio\nShort and sweet."
save("", ""); assert A._business_for_task() == ""
print("4 a task carries the opening, ends on a sentence and points to the rest; a short profile rides whole")

assert A.get_business(_auth=True)["max"] == A.BUSINESS_ABOUT_MAX
js = open(os.path.join(here, '..', 'plugins', 'suburban-orchestration', 'dashboard', 'dist', 'index.js')).read()
box = js[js.index('so-biz-ta"'):js.index('so-biz-ta"') + 120]
assert "maxLength" not in box, "the page still cuts the text itself: " + box
assert "about[:4000]" not in open(os.path.join(here, '..', 'connectors', 'app.py')).read()
print("5 the page is told the limit and no longer trims the text")
print("ALL OK")
