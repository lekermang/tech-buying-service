"""Private, local test transport. No busy workers, external URLs or production credentials."""
import sys,json,contextlib,types
from pathlib import Path
sys.path.insert(0,str(Path.cwd()/'tests'/'staff'))
with contextlib.redirect_stdout(sys.stderr):
    import test_owner_budget_local as db
    conn=db.setup()
    cur=conn.cursor()
    db.fake_polza({})
for page in sys.stdin:
    x=json.loads(page)
    with contextlib.redirect_stdout(sys.stderr):
        if x['action']=='totals':
            cur.execute(f"""SELECT tool,status,count(*),sum(cost_kop)::bigint FROM {db.SCHEMA}.tool_executions
                            GROUP BY 1,2 ORDER BY 1,2""")
            result=200,dict(rows=cur.fetchall(),actual_provider_calls=len(db.calls))
        else:
            assert x['action'] in ('voice_info','budget_info','atom_tts_begin_v2','atom_tts_settle_v2','atom_playback')
            ev={'httpMethod':x['method'],'headers':{'X-Auth-Token':x['session']},
                'queryStringParameters':dict(action=x['action']), 'body':json.dumps(x.get('body')) if x.get('body') else None}
            r=db.I.handler(ev,types.SimpleNamespace(request_id='test-local'))
            result=r['statusCode'],json.loads(r['body'] or '{}')
    print(json.dumps(result),flush=True)
conn.close()
