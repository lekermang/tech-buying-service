"""Offline regression checks. No DB, provider calls, keys, or user data."""
import os,sys,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'backend/staff'))
import owner_memory as M
import owner_budget as B
class Guard(unittest.TestCase):
    def test_short_first(self):
        for size in (20,50,100,200,500):
            q='Что я спрашивал в начале?'
            turns=[(1,'user','Кофе?')]+[(i,'assistant' if i%2==0 else 'user',f'Дальнейшая фраза {i}') for i in range(2,size+1)]+[(size+1,'user',q)]
            self.assertEqual(M.local_query(q),('start',None))
            self.assertIn('Кофе?',M.answer_local('start',None,turns,q))
            self.assertIn('Кофе?',M.context(turns,q)[0]['content'])
            self.assertNotIn(q,str(M.context(turns,q)))
    def test_empty(self):
        q='Что я спросил в начале?'
        self.assertEqual(M.local_query(q),('start',None))
        self.assertIn('ещё ничего',M.answer_local('start',None,[(1,'user',q),(2,'user',q)],q))
    def test_daily_boundaries(self):
        def usage(cursor,uid=None,home=False):
            return {'total':29999 if home else 99999,'answer':0,'voice':0}
        with patch.object(B,'usage',usage):
            self.assertFalse(B.summary(None)['unlimited'])
            self.assertEqual(B.summary(None)['cap_kop'],100000)
            for tool in B.TOOLS+B.HOME_TOOLS:
                B._check(None,tool,1)
                for n in (2,0,None,-1,True):
                    with self.assertRaises(B.BudgetError):B._check(None,tool,n)
    def test_isolation(self):
        def usage(cursor,uid=None,home=False):
            return {'total':0 if home else 100000}
        with patch.object(B,'usage',usage):
            B._check(None,B.HOME_TTS,100)
            with self.assertRaises(B.BudgetError):B._check(None,B.ANSWER,1)
    def test_voice(self):
        self.assertEqual(B.TTS_MODEL,"minimax/speech-2.8-turbo")
        self.assertEqual(B.TTS_VOICE,"Deep_Voice_Man")
if __name__=="__main__":unittest.main()
