"""Envelope pitch shifter: mapping, attack/release, fractional pitch and
workspace size. Host tests validate the kernel; GP-5 slot-meter qualification
is a separate hardware step."""
import ctypes as ct
import math
import os
import sys
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from host import build
FS=44100.0

def tone(freq,n,amp=.45):
    return [amp*math.sin(2*math.pi*freq*i/FS) for i in range(n)]

def zero_cross_frequency(y):
    crossings=[]
    for i in range(1,len(y)):
        if y[i-1]<0.0<=y[i]:
            a=y[i-1];b=y[i]
            crossings.append(i-1-a/(b-a))
    return (len(crossings)-1)/((crossings[-1]-crossings[0])/FS)

class EnvelopePitchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c=ct.CDLL(str(build(ROOT/('build/envelope_pitch_host'+('.dll' if os.name=='nt' else '.so')),
                              ROOT/'tests/envelope_pitch_host.c')))
        cls.c.ep_state_bytes.restype=cls.c.ep_history_bytes.restype=cls.c.ep_modulation_bytes.restype=ct.c_uint
        cls.c.ep_map.argtypes=[ct.c_float,ct.POINTER(ct.c_float)];cls.c.ep_map.restype=ct.c_float
        cls.c.ep_ratio.argtypes=[ct.c_float];cls.c.ep_ratio.restype=ct.c_float
        cls.c.ep_envelope.restype=ct.c_float
        cls.c.ep_process.argtypes=[ct.POINTER(ct.c_float),ct.POINTER(ct.c_float),ct.c_uint,ct.POINTER(ct.c_float)]

    def params(self,lo=-1.0,hi=1.0,invert=0,attack=8,release=180,threshold=15,noise=0,mix=100):
        return (ct.c_float*8)(lo,hi,invert,attack,release,threshold,noise,mix)

    def process(self,x,p,reset=True):
        if reset:self.c.ep_init()
        a=(ct.c_float*len(x))(*x);y=(ct.c_float*len(x))()
        self.c.ep_process(a,y,len(x),p)
        return list(y)

    def test_history_reuses_modulation_workspace_and_slot_state_stays_small(self):
        c=self.c
        self.assertEqual(c.ep_history_bytes(),c.ep_modulation_bytes())
        self.assertLessEqual(c.ep_state_bytes(),120)

    def test_pitch_ratio_is_accurate_through_full_twelve_semitone_range(self):
        for semitones in (-12.0,-10.0,-7.0,-1.25,-0.01,0.0,0.75,1.5,4.0,7.0,10.0,12.0):
            actual=self.c.ep_ratio(semitones)
            expected=2.0**(semitones/12.0)
            self.assertAlmostEqual(actual,expected,delta=1.0e-5)

    def test_envelope_maps_min_to_max_and_invert_reverses_it(self):
        p=self.params(-12.0,12.0,0,threshold=10)
        threshold=0.0001+10*0.0005
        self.assertAlmostEqual(self.c.ep_map(0.0,p),-12.0,places=5)
        self.assertAlmostEqual(self.c.ep_map(threshold+0.2,p),12.0,places=5)
        p=self.params(-12.0,12.0,1,threshold=10)
        self.assertAlmostEqual(self.c.ep_map(0.0,p),12.0,places=5)
        self.assertAlmostEqual(self.c.ep_map(threshold+0.2,p),-12.0,places=5)

    def test_attack_and_release_follow_the_selected_time_constants(self):
        c=self.c;p=self.params(0.0,1.0,attack=100,release=500,threshold=0)
        c.ep_init()
        self.process([0.3]*441,p,reset=False) # 10 ms into a 100 ms attack
        early=c.ep_envelope()
        self.assertGreater(early,0.0);self.assertLess(early,0.08)
        self.process([0.3]*4410,p,reset=False)
        high=c.ep_envelope();self.assertGreater(high,early*2.0)
        self.process([0.0]*441,p,reset=False)
        self.assertGreater(c.ep_envelope(),high*0.9) # 10 ms into 500 ms release

    def test_fractional_semitone_pitch_works_in_both_directions(self):
        f0=220.0;n=44100
        for semitones in (-12.0,-7.0,-1.25,1.25,7.0,12.0):
            p=self.params(semitones,semitones,attack=8,release=180,threshold=10)
            y=self.process(tone(f0,n),p)
            got=zero_cross_frequency(y[18000:])
            want=f0*2.0**(semitones/12.0)
            self.assertLess(abs(1200.0*math.log2(got/want)),5.0,(semitones,got,want))

    def test_optional_noise_path_is_off_by_default_and_changes_pitch_when_enabled(self):
        x=tone(220.0,12000)
        p=self.params(0.5,0.5,threshold=0,noise=0)
        normal=self.process(x,p)
        p=self.params(0.5,0.5,threshold=0,noise=1)
        noisy=self.process(x,p)
        self.assertGreater(max(abs(a-b) for a,b in zip(normal,noisy)),1.0e-5)

    def test_mix_keeps_the_guitar_under_the_shifted_note(self):
        x=tone(220.0,22050)
        dry=self.process(x,self.params(12.0,12.0,threshold=0,mix=0))
        self.assertLess(max(abs(a-b) for a,b in zip(dry[4410:],x[4410:])),1.0e-6)   # MIX 0: the guitar unchanged
        full=self.process(x,self.params(12.0,12.0,threshold=0,mix=100))
        half=self.process(x,self.params(12.0,12.0,threshold=0,mix=50))
        for i in range(8820,22050,997):   # MIX 50: halfway between the guitar and the shifted note
            self.assertAlmostEqual(half[i],(x[i]+full[i])/2.0,delta=1.0e-4)

    def test_registry_menu_and_short_name(self):
        import json
        d=json.loads((ROOT/'web/effects.json').read_text())
        e=d['effects']['67']
        self.assertEqual(e['short'],'EPITCH');self.assertLessEqual(len(e['short']),6)   # the pedal's block boxes hold six letters
        self.assertEqual([p['name'] for p in e['params']],['MIN','MAX','INVERT','ATTACK','RELEASE','THRESH','NOISE','MIX'])
        self.assertEqual(d['picker'][8][-1],67)   # on the pedal's own PITCH menu too

if __name__=='__main__':unittest.main()
