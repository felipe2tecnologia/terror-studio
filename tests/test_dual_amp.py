"""Terror dual AMP (engine/stereo.h): two AMP (NAM) blocks side by side play in
parallel, the first on the left and the second on the right, when the second
one's STEREO is ON; blended in MONO output; delays, reverbs and modulation
after the pair keep it, any other block (an EQ too) folds it to mono (each AMP
has its own BASS/MIDDLE/TREBLE); a switched-off AMP hands its side to the
other; PING plays mono beside a pair. The DSP holds two AMP records (one per
block). Host evidence only; pedal DSP cost is measured separately."""
import ctypes as ct,json,math,os,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from host import build
import fcm_bank as B
import fcm_files as F
from test_fcm import model,crc_of,words
FCM,EQ,TS,RV6,PING,EMPTY=33,2,9,19,60,255
IR,DELUXE,CHIME,SL100=3,45,47,61   # native amp heads: no STEREO, two in a row are a pair
STEREO=7   # Frost 0.2.0: parameter 6 is NAM QUALITY
FS=44100
N=12000
CUT=6000   # after the switch-on fades: compare the settled part
APPLIED,BAD_OPERATION=0,5
def energy(x):return sum(v*v for v in x)
def sine(n=N,f=196,a=.3):return [a*math.sin(2*math.pi*f*i/FS) for i in range(n)]
class PairChain(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        c=cls.c=ct.CDLL(str(build(ROOT/('build/dual_amp_chain.dll' if os.name=='nt' else 'build/dual_amp_chain.so'),ROOT/'tests/library_host.c')))
        c.lib_set.argtypes=[ct.c_uint,ct.c_uint,ct.c_uint,ct.c_float]
        c.lib_process_stereo.argtypes=[ct.c_uint]+[ct.POINTER(ct.c_float)]*3+[ct.c_uint]
        c.lib_bound.restype=ct.c_float;c.lib_parameter_name.restype=ct.c_char_p
    def tearDown(self):self.c.lib_stereo(0)
    def chain(self,types,params=None):
        c=self.c;types=list(types)+[EMPTY]*(9-len(types));c.lib_init(0);a=(ct.c_uint*9)(*types)
        self.assertEqual(c.lib_configure(0,a,9),1,types)
        for slot,t in enumerate(types):
            for p,v in (params or {}).get(slot,{}).items():self.assertEqual(c.lib_set(0,slot,p,v),1,(slot,p,v))
            if t!=EMPTY:self.assertEqual(c.lib_enable(0,slot,1),1)
    def run_(self,x):
        a=(ct.c_float*len(x))(*x);l=(ct.c_float*len(x))();r=(ct.c_float*len(x))()
        self.assertEqual(self.c.lib_process_stereo(0,a,l,r,len(x)),0)
        L,R=list(l),list(r);self.assertTrue(all(math.isfinite(v) for v in L+R));return L,R
    def mono(self,types,params,x):
        self.c.lib_stereo(0);self.chain(types,params);L,R=self.run_(x);self.assertEqual(L,R);return L
    def pair_state(self):
        s=self.c.lib_pair_state();return s&15,(s>>4)&15,(s>>8)&15,s>>12
    def side_state(self):s=self.c.lib_side_state();return s&255,s>>8
    def close(self,a,b,tol=1e-5,what=''):
        worst=max(abs(u-v) for u,v in zip(a,b));self.assertLess(worst,tol,what)
    A={1:-6.0};Bp={1:9.0,STEREO:1}
    def test_registry_and_catalog(self):
        c=self.c
        self.assertEqual(c.lib_parameter_count(FCM),8);self.assertEqual(c.lib_parameter_name(FCM,STEREO),b'STEREO')
        self.assertEqual([c.lib_bound(FCM,STEREO,i) for i in range(3)],[0.,1.,0.])
        p=json.loads((ROOT/'web/effects.json').read_text())['effects'][str(FCM)]['params'][STEREO]
        self.assertEqual((p['name'],p['min'],p['max'],p['initial'],p['labels']),('STEREO',0,1,0,['OFF','ON']))
    def test_pair_plays_the_first_left_and_the_second_right(self):
        x=sine();ya=self.mono([FCM],{0:self.A},x);yb=self.mono([FCM],{0:{1:9.0}},x)
        self.assertGreater(energy([u-v for u,v in zip(ya[CUT:],yb[CUT:])]),1e-3)   # the two really differ
        self.c.lib_stereo(1);self.chain([FCM,FCM],{0:self.A,1:self.Bp});L,R=self.run_(x)
        self.assertEqual(self.pair_state(),(1,1,1,0));self.assertEqual(self.side_state(),(9,1))
        self.close(L[CUT:],ya[CUT:],what='left = first AMP');self.close(R[CUT:],yb[CUT:],what='right = second AMP')
    def test_mono_output_blends_the_two(self):
        x=sine();ya=self.mono([FCM],{0:self.A},x);yb=self.mono([FCM],{0:{1:9.0}},x)
        self.c.lib_stereo(0);self.chain([FCM,FCM],{0:self.A,1:self.Bp});L,R=self.run_(x)
        self.assertEqual(L,R);self.close(L[CUT:],[(u+v)/2 for u,v in zip(ya[CUT:],yb[CUT:])])
    def test_stereo_off_keeps_the_series_chain(self):
        self.c.lib_stereo(1);self.chain([FCM,FCM],{0:self.A,1:{1:9.0}});L,R=self.run_(sine())
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[0],0)
        self.chain([FCM,TS,FCM],{0:self.A,2:self.Bp});L,R=self.run_(sine())                   # not side by side
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[0],0)
        self.chain([FCM,EMPTY,FCM],{0:self.A,2:self.Bp});self.run_(sine(640))                 # an empty slot between: still a pair
        self.assertEqual(self.pair_state()[:3],(1,1,2))
    def test_the_amps_own_tone_is_per_side(self):
        x=sine();ya=self.mono([FCM],{0:{1:-6.0,3:-9.0}},x);yb=self.mono([FCM],{0:{1:9.0,5:6.0}},x)
        self.c.lib_stereo(1);self.chain([FCM,FCM],{0:{1:-6.0,3:-9.0},1:{1:9.0,5:6.0,STEREO:1}});L,R=self.run_(x)
        self.close(L[CUT:],ya[CUT:],what='left = first AMP with its BASS');self.close(R[CUT:],yb[CUT:],what='right = second AMP with its TREBLE')
    def test_other_blocks_after_the_pair_fold_or_keep_it(self):
        self.c.lib_stereo(1)
        self.chain([FCM,FCM,TS],{0:self.A,1:self.Bp});L,R=self.run_(sine())
        self.assertEqual(self.side_state(),(9,0));self.assertEqual(L,R)                     # a drive after it: mono
        self.chain([FCM,FCM,RV6],{0:self.A,1:self.Bp});L,R=self.run_(sine())
        self.assertEqual(self.side_state(),(9,1));self.assertGreater(energy([u-v for u,v in zip(L,R)]),1e-3)
        self.chain([FCM,FCM,EQ],{0:self.A,1:self.Bp});L,R=self.run_(sine())             # an EQ after it: mono (no room to filter the side)
        self.assertEqual(self.side_state(),(9,0));self.assertEqual(L,R)
    def test_a_switched_off_amp_hands_its_side_to_the_other(self):
        x=sine();self.c.lib_stereo(1);self.chain([FCM,FCM],{0:self.A,1:self.Bp});self.run_(x)
        self.assertEqual(self.c.lib_enable(0,1,0),1);L,R=self.run_(x)
        self.close(L[CUT:],R[CUT:],what='right follows the left');self.assertGreater(energy(L[CUT:]),1e-3)
        self.assertEqual(self.c.lib_enable(0,1,1),1);self.assertEqual(self.c.lib_enable(0,0,0),1);L,R=self.run_(x)
        self.close(L[CUT:],R[CUT:],what='left follows the right')
    def test_two_native_heads_play_left_and_right(self):
        x=sine();ya=self.mono([DELUXE],{},x);yb=self.mono([CHIME],{},x)
        self.assertGreater(energy([u-v for u,v in zip(ya[CUT:],yb[CUT:])]),1e-3)              # the two heads really differ
        self.c.lib_stereo(1);self.chain([DELUXE,CHIME]);L,R=self.run_(x)
        self.assertEqual(self.pair_state(),(1,1,1,0));self.assertEqual(self.side_state(),(9,1))
        self.close(L[CUT:],ya[CUT:],what='left = first head');self.close(R[CUT:],yb[CUT:],what='right = second head')
    def test_two_native_heads_blend_in_mono(self):
        x=sine();ya=self.mono([DELUXE],{},x);yb=self.mono([SL100],{},x)
        self.c.lib_stereo(0);self.chain([DELUXE,EMPTY,SL100]);L,R=self.run_(x)
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[:3],(1,1,2))
        self.close(L[CUT:],[(u+v)/2 for u,v in zip(ya[CUT:],yb[CUT:])])
    def test_a_nam_before_a_head_stays_in_series(self):
        self.c.lib_stereo(1);self.chain([FCM,DELUXE],{0:self.A});L,R=self.run_(sine())       # a drive capture feeding a head
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[0],0)
        self.chain([DELUXE,TS,CHIME]);L,R=self.run_(sine())                                 # not side by side
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[0],0)
    def test_a_head_then_a_nam_pairs_only_with_stereo_on(self):
        self.c.lib_stereo(1);self.chain([DELUXE,FCM],{1:{1:9.0}});L,R=self.run_(sine())
        self.assertEqual(L,R);self.assertEqual(self.pair_state()[0],0)
        self.chain([DELUXE,FCM],{1:self.Bp});L,R=self.run_(sine())
        self.assertEqual(self.pair_state(),(1,1,1,0));self.assertGreater(energy([u-v for u,v in zip(L,R)]),1e-3)
    def test_a_cabinet_after_the_heads_folds_to_mono(self):
        self.c.lib_stereo(1);self.chain([DELUXE,CHIME,IR]);L,R=self.run_(sine())             # one IR for both: mono
        self.assertEqual(self.side_state(),(9,0));self.assertEqual(L,R)
        self.chain([DELUXE,CHIME,RV6]);L,R=self.run_(sine())
        self.assertEqual(self.side_state(),(9,1));self.assertGreater(energy([u-v for u,v in zip(L,R)]),1e-3)
    def test_ping_plays_mono_beside_a_pair(self):
        x=sine();self.c.lib_stereo(1)
        self.chain([FCM,FCM],{0:self.A,1:self.Bp});L,R=self.run_(x);side=[u-v for u,v in zip(L,R)]
        self.chain([FCM,FCM,PING],{0:self.A,1:self.Bp,2:{0:100,1:40,2:60}});L,R=self.run_(x)
        self.assertEqual(self.side_state(),(9,1))
        self.close([u-v for u,v in zip(L,R)],side,1e-5,'the side is the pair\'s, PING adds none')
class Records(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        ext='dll' if os.name=='nt' else 'so'
        cls.c=ct.CDLL(str(build(ROOT/f'build/dual_fcm_host.{ext}',ROOT/'tests/fcm_host.c')))
        cls.c.fcm_loaded.restype=ct.c_uint
    def setUp(self):self.c.fcm_rx_reset();self.token=500
    def cmd(self,op,index=0,crc=0,offset=0,data=(),record=0):
        self.token+=1;q=F.request(self.token,op|(record<<8),index,crc,offset,data)
        a=(ct.c_uint8*len(q))(*q);r=(ct.c_uint8*48)();self.c.fcm_command(a,len(q),r)
        return F.decode(bytes(r))
    def send(self,index,rec,record):
        crc=crc_of(rec);w=words(rec)
        self.assertEqual(self.cmd(F.BEGIN,index,crc,record=record)['status'],APPLIED)
        for o in range(0,100,20):self.assertEqual(self.cmd(F.WRITE,index,crc,o,w[o:o+20],record=record)['status'],APPLIED)
        return self.cmd(F.COMMIT,index,crc,record=record)
    def run_(self,x,p):
        a=(ct.c_float*len(x))(*x);b=(ct.c_float*len(x))();pp=(ct.c_float*7)(*(list(p)+[0]*(7-len(p))))
        self.c.fcm_block(a,b,len(x),64,pp);return list(b)
    def fresh(self):self.c.fcm_reset_state()
    def x(self,n=2048):return [0.4*math.sin(2*math.pi*196*i/44100)*min(1,i/400) for i in range(n)]
    def test_two_records_play_their_own_models(self):
        a=B.pack_record('LEFT',model(gain=1.5));b=B.pack_record('RIGHT',model(gain=3.0,drive=20.0))
        self.fresh();d=self.run_(self.x(),[7,0,50])                                   # default
        self.assertEqual(self.send(3,a,0)['held_index'],3)
        r=self.send(7,b,1);self.assertEqual((r['status'],r['held_index'],r['state']),(APPLIED,7,2))
        self.assertEqual(self.cmd(F.STATUS)['held_index'],3)                           # record 0 untouched
        self.fresh();y3=self.run_(self.x(),[3,0,50]);self.fresh();y7=self.run_(self.x(),[7,0,50])
        self.assertNotEqual(y7,d);self.assertNotEqual(y7,y3)
        self.assertEqual(self.cmd(F.CLEAR,record=1)['held_index'],0xffffffff)
        self.fresh();self.assertEqual(self.run_(self.x(),[7,0,50]),d)
        self.fresh();self.assertEqual(self.run_(self.x(),[3,0,50]),y3)
        self.assertEqual(self.cmd(F.STATUS,record=2)['status'],BAD_OPERATION)
    def test_a_commit_to_the_other_record_does_not_restart_a_playing_block(self):
        a=B.pack_record('LEFT',model(gain=1.5));b=B.pack_record('RIGHT',model(gain=3.0))
        self.send(3,a,0);self.fresh();p=self.run_(self.x(512),[3,0,50]);self.send(7,b,1);q=self.run_(self.x(),[3,0,50])
        self.c.fcm_rx_reset();self.send(3,a,0);self.fresh();p2=self.run_(self.x(512),[3,0,50]);q2=self.run_(self.x(),[3,0,50])
        self.assertEqual((p,q),(p2,q2))
if __name__=='__main__':unittest.main()
