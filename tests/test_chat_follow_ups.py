""""I'll tell you when it's ready" is kept by Agent OS, not left to the assistant's memory.

The owner asked for work in Chat, was told they would hear back, and never did: nothing wakes the
assistant when a task ends. Checks:
  1 a task handed out while the owner's question is open is remembered against that chat, and the
    assistant is told what to say; one created when no owner question is open (an agent delegating,
    or the owner last wrote long ago, or the answer was already given) belongs to no chat,
  2 finishing it writes one update in that chat with the agent's summary, counted as unread,
  3 a question for the owner and a stop each write their own update; a part of the task reports
    under the task the owner asked for; the same event twice is one update,
  4 the list of chats says which chat has something new; opening it clears the count,
  5 a task closed without the agent's tool (by the owner or the board) is still reported,
  6 secrets in a summary are not shown, and a failure in any of this never breaks the task itself.

Run:  python3 tests/test_chat_follow_ups.py     (needs connectors/requirements.txt installed)"""
import os, sys, tempfile, sqlite3, time
from cryptography.fernet import Fernet
d = tempfile.mkdtemp()
os.environ.update(DASHBOARD_TOKEN='tok', CONNECTORS_KEY=Fernet.generate_key().decode(), CHAT_FILES_DIR=d,
                  CONNECTORS_DB=os.path.join(d, 'c.db'), AOS_BACKUP_CONFIG=d, HERMES_HOME_RO=d)
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '..', 'connectors'))
import app as A

# The engine's store, as the engine writes it.
eng = sqlite3.connect(os.path.join(d, 'state.db'))
eng.executescript("""
CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, title TEXT, message_count INTEGER, started_at REAL,
  last_activity_at REAL, last_activity_description TEXT, parent_session_id TEXT);
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, role TEXT, content TEXT,
  tool_calls TEXT, tool_name TEXT, timestamp REAL);""")
def say(sid, role, text, calls=None, ago=0, source='tui'):
    eng.execute("INSERT OR IGNORE INTO sessions VALUES(?,?,?,?,?,?,?,NULL)", (sid, source, sid, 0, time.time(), time.time(), ''))
    eng.execute("INSERT INTO messages(session_id, role, content, tool_calls, timestamp) VALUES(?,?,?,?,?)",
                (sid, role, text, calls, time.time() - ago))
    eng.execute("UPDATE sessions SET message_count = message_count + 1 WHERE id=?", (sid,))
    eng.commit()

# The team board, as far as these paths use it.
issues, n = {}, [0]
def fake_get(path):
    key = path.rsplit('/', 1)[-1]
    for i in issues.values():
        if key in (i['id'], i['identifier']):
            return dict(i)
    raise RuntimeError('404')
def make(title, parent=None, agent='ag1'):
    n[0] += 1
    i = {'id': '0000aaaa-0000-4000-8000-%012d' % n[0], 'identifier': 'SUBA-%d' % n[0], 'title': title, 'status': 'todo',
         'assigneeAgentId': agent, 'parentId': parent}
    issues[i['id']] = i
    return i
A._pc_get = fake_get
A._require_bundled = lambda: None
A._tool_agents = lambda: ('co1', [{'id': 'ag1', 'name': 'Calliope', 'status': 'idle', 'adapterConfig': {}}])
A._create_issue = lambda cid, ag, title, desc, pr, **k: make(title)['identifier']
A._proj_task_context = lambda a: ''
A._proj_link_task = lambda a, key, title: ''
A._set_issue = lambda issue, status, comment, **k: issues[issue['id']].update(status=status)
A._ask_close = lambda iid: None
def view(): return A.chat_updates(_auth=True)
def assign(title): return A.t_assign_task({'agent': 'Calliope', 'title': title, 'description': 'Write it and save it to the project.'})

# 1
say('chatA', 'user', 'Please draft the proposal', ago=30)
say('chatA', 'assistant', '', calls='[{"function":{"name":"assign_task"}}]', ago=5)
out = assign('Draft the proposal')
assert 'SUBA-1' in out and 'post an update in this chat' in out and 'Do not promise' in out, out
w = view()['waiting']
assert len(w) == 1 and w[0]['session_id'] == 'chatA' and w[0]['task'] == 'SUBA-1' and w[0]['agent'] == 'Calliope', w
say('chatA', 'assistant', 'Calliope has it. Agent OS will post the result here.')
out = assign('An agent delegating to another')          # the owner's question was already answered
assert 'post an update' not in out and len(view()['waiting']) == 1, out
say('chatOld', 'user', 'old question', ago=3600)
eng.execute("DELETE FROM messages WHERE session_id='chatA'"); eng.commit()
assert A._owner_chat_session() == '', 'a question from an hour ago is not an open one'
say('paperclip:run1', 'user', 'agent work', source='api_server')
assert A._owner_chat_session() == '', "an agent's working session is never the owner's chat"
print('1 a task is tied to the chat that is asking, and only then; the assistant is told what to say')

# 2
r = A.t_complete_task({'task': 'SUBA-1', 'agent_id': 'ag1', 'summary': 'Proposal drafted and saved as proposal-v1.docx in the project.'})
assert 'finished' in r
v = view()
assert v['unread'] == 1 and len(v['updates']) == 1 and not v['waiting'], v
u = v['updates'][0]
assert (u['session_id'], u['kind'], u['task'], u['read']) == ('chatA', 'done', 'SUBA-1', False), u
assert 'proposal-v1.docx' in u['text'] and u['headline'] == 'SUBA-1 finished' and u['at_ms'] > 0 and u['title'] == 'Draft the proposal', u
print('2 finishing writes one unread update in that chat, with the summary')

# 3
say('chatB', 'user', 'Build the price sheet', ago=20)
assign('Build the price sheet')                                              # SUBA-3
big = issues[[k for k, i in issues.items() if i['identifier'] == 'SUBA-3'][0]]
part = make('Part: gather prices', parent=big['id'])                         # SUBA-4
assert A._followup_event(part, 'needs_you', 'Which supplier list should I use?')
assert not A._followup_event(part, 'needs_you', 'Which supplier list should I use?'), 'the same event twice is one update'
assert not A._followup_event(part, 'done', 'part done'), 'a finished part is not the finished task'
assert A._followup_event({'id': big['id']}, 'stopped', 'Agent OS stopped it after too many tries.')
ups = [x for x in view()['updates'] if x['session_id'] == 'chatB']
assert [x['kind'] for x in ups] == ['needs_you', 'stopped'] and ups[0]['text'].startswith('Part SUBA-4: Which supplier'), ups
assert all(x['task'] == 'SUBA-3' for x in ups) and len(view()['waiting']) == 1, 'still waited on until it is finished'
assert not A._followup_event(make('Nobody asked for this in chat'), 'done', 'x')
print('3 a question, a stop and a part each report once, under the task the owner asked for')

# 4
say('chatA', 'user', 'thanks', ago=1)
s = A.chat_sessions(_auth=True)
got = {x['id']: x['unread'] for x in s['mine']}
assert got.get('chatA') == 1 and got.get('chatB') == 2, got
v = A.chat_updates_read(A.ChatUpdatesRead(session_id='chatB'), _auth=True)
assert v['unread'] == 1 and all(x['read'] for x in v['updates'] if x['session_id'] == 'chatB')
v = A.chat_updates_read(A.ChatUpdatesRead(ids=[u['id']]), _auth=True)
assert v['unread'] == 0 and len(v['updates']) == 3, 'read updates stay in the chat'
print('4 the chat list shows which chat has something new, and opening it clears the count')

# 5
big['status'] = 'done'
with A.closing(A._fu_db()) as con:
    con.execute("UPDATE chat_followups SET created_at=?", ((A._now() - A.datetime.timedelta(minutes=5)).isoformat(),)); con.commit()
A._FU_SWEEP['at'] = 0
v = view()
last = v['updates'][-1]
assert last['kind'] == 'done' and last['task'] == 'SUBA-3' and v['unread'] == 1 and not v['waiting'], v
A._FU_SWEEP['at'] = 0
assert len(view()['updates']) == 4, 'reported once'
print('5 a task closed by the owner or the board is still reported, once')

# 6
say('chatC', 'user', 'Rotate the key', ago=10)
assign('Rotate the key')
t = issues[[k for k, i in issues.items() if i['title'] == 'Rotate the key'][0]]
A._followup_event(t, 'done', 'Done. New key is sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789 and it works.')
txt = view()['updates'][-1]['text']
assert 'AbCdEfGhIjKlMnOp' not in txt, txt
A._fu_db = lambda: (_ for _ in ()).throw(RuntimeError('database gone'))
assert A._followup_event(t, 'stopped', 'x') is False and A._followup_track('SUBA-9', 't', 'a') is False
out = assign('Still works')
assert 'created and assigned' in out
print('6 secrets are not shown, and a failure here never breaks the task')
print('ok')
