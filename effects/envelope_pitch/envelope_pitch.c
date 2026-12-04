#include "envelope_pitch.h"
#include "../common/filters.h"
#include "../wah/wah.h"   /* frost_expression_q: the expression pedal, for MODE PEDAL (Terror) */
#include "../../engine/hot_code.h"
#include "../../engine/overlay_far_on.h"

/* One head, linear interpolation and a short coarse window keep this smaller
 * than the two-head octave pedal. */
#define FROST_PS_PREFIX envpitch
#define FROST_PS_FN FROST_HOT FROST_NOINLINE FROST_OVL(envpitch) static
#define FROST_PS_SMALL FROST_COLD
#define FROST_PS_LINEAR 1
#define FROST_PS_COARSE_W 32u
#include "../common/pitch_shift_impl.h"
#undef FROST_PS_PREFIX
#undef FROST_PS_FN
#undef FROST_PS_LINEAR
#undef FROST_PS_SMALL
#undef FROST_PS_COARSE_W

typedef char frost_envpitch_history_fits[(sizeof(FrostPsHistory)==sizeof(FrostModulation))?1:-1];
typedef char frost_envpitch_state_fits[(sizeof(FrostEnvPitch)<=120u)?1:-1];

/* The head's settings follow the direction, as the octave pedal's two heads
 * (effects/octave): lowering starts at the newest audio and scans every 4th
 * sample; raising starts 12 ms back and scans every 2nd sample, since each of
 * its grains lasts only one jump. One set for both (every 8th sample) could
 * not keep up beyond about 5 semitones: the head reached its limit and stayed
 * there, and the guitar came out unshifted. */
#define ENVPITCH_DOWN_MIN 48.0f
#define ENVPITCH_UP_MIN 32.0f
#define ENVPITCH_UP_FADE 256u
#define ENVPITCH_UP_START (ENVPITCH_UP_MIN+(float)ENVPITCH_UP_FADE+536.0f)
#define ENVPITCH_HOLD 1100u
#define ENVPITCH_WET_STEP 0.02f
/* MODE (p[6]): 0 ENV, 1 ENV+NOISE (the old NOISE switch), 2 PEDAL. In PEDAL the pitch goes from MIN (heel, or the
 * footswitch up) to MAX (toe, or the footswitch held) at a steady speed: ATTACK is the time of the whole rise,
 * RELEASE of the whole fall (a whammy's "ricochet"). One step per sample is 1000/FS/ms of the way. */
#define ENVPITCH_MODE_PEDAL 1.5f
#define ENVPITCH_MS_STEP (1000.0f/FROST_FS)

/* 2^(semitones/12), tenth-order Taylor over [-12,+12]. The degree-10
 * approximation keeps ratio error below the host-test tolerance and avoids
 * libm / a table lookup on the M4. */
static inline __attribute__((always_inline)) float envpitch_ratio(float semitones)
{
    float x=semitones*0.0577622650f;
    return 1.0f+x*(1.0f+x*(0.5f+x*(0.166666667f+x*(0.041666667f+
           x*(0.008333333f+x*(0.001388889f+x*(0.000198412698f+
           x*(0.0000248015873f+x*(0.00000275573192f+
           x*0.000000275573192f)))))))));
}

/* THRESH 0..100 maps to an input level of 0.0001..0.0501. Full envelope
 * travel is reached 0.2 above that threshold. MIN/MAX are signed semitones. */
static inline __attribute__((always_inline)) float envpitch_map(float envelope,const float *p)
{
    float threshold=0.0001f+frost_clampf(p[5],0.0f,100.0f)*0.0005f;
    float amount=frost_clampf((envelope-threshold)*5.0f,0.0f,1.0f);
    float lo=frost_clampf(p[0],-12.0f,12.0f),hi=frost_clampf(p[1],-12.0f,12.0f);
    if(p[2]>=0.5f)amount=1.0f-amount;
    return frost_clampf(lo+amount*(hi-lo),-12.0f,12.0f);
}
/* MODE PEDAL: the pedal's travel (0 heel .. 1 toe) instead of the envelope; INVERT swaps heel and toe. */
static inline __attribute__((always_inline)) float envpitch_pedal(float travel,const float *p)
{
    float lo=frost_clampf(p[0],-12.0f,12.0f),hi=frost_clampf(p[1],-12.0f,12.0f);
    if(p[2]>=0.5f)travel=1.0f-travel;
    return frost_clampf(lo+travel*(hi-lo),-12.0f,12.0f);
}
/* The travel moves toward the latest expression value (0 until one arrives: the heel) at the set speed: the whole
 * way in ATTACK ms going up, in RELEASE ms coming down. A real pedal with short times follows the foot; a
 * footswitch sending 127 while held and 0 when released glides up and back. */
static inline __attribute__((always_inline)) float envpitch_travel(float at,const float *p)
{
    uint32_t q=frost_expression_q;
    float target=q?(float)(q-1u)*(1.0f/127.0f):0.0f;
    float step=ENVPITCH_MS_STEP/frost_clampf(target>at?p[3]:p[4],1.0f,1000.0f);
    if(target>at){at+=step;return at>target?target:at;}
    at-=step;return at<target?target:at;
}

static inline __attribute__((always_inline)) void envpitch_config(FrostPsConfig *c,float ratio,unsigned down)
{
    c->ratio=ratio;c->jmin=64u;c->good=0.97f;c->refresh=0u;
    if(down){c->dmin=ENVPITCH_DOWN_MIN;c->dmax=1600.0f;c->jmax=1400u;c->every=4u;c->phase=1u;c->fade_min=128u;c->fade_max=1024u;}
    else{c->dmin=ENVPITCH_UP_MIN;c->dmax=1650.0f;c->jmax=1336u;c->every=2u;c->phase=0u;c->fade_min=64u;c->fade_max=ENVPITCH_UP_FADE;}
}

void frost_envpitch_reset(FrostEnvPitch *s)
{
    if(s->ring)frost_ps_zero(s->ring,sizeof(FrostPsHistory));
    frost_ps_zero(&s->in,sizeof s->in);
    s->envelope=s->wet=0.0f;
    s->noise=0x6d2b79f5u;s->direction=0u;
    frost_ps_splicer_reset(&s->head,ENVPITCH_UP_START);
}

FROST_HOT FROST_NOINLINE FROST_OVL(envpitch)
float frost_envpitch_sample(FrostEnvPitch *s,float x,const float *p)
{
    FrostPsHistory *h=(FrostPsHistory *)(void *)s->ring;
    FrostPsConfig c;
    float magnitude=frost_absf(x),coefficient,pitch,ratio,shifted;
    unsigned direction,active,onset,down;
    if(p[6]>=ENVPITCH_MODE_PEDAL){   /* PEDAL: the envelope field keeps the pedal's travel */
        s->envelope=envpitch_travel(s->envelope,p);
        pitch=envpitch_pedal(s->envelope,p);
    }else{
        coefficient=frost_time_ms(magnitude>s->envelope?p[3]:p[4]);
        s->envelope+=coefficient*(magnitude-s->envelope);
        pitch=envpitch_map(s->envelope,p);
    }

    /* Optional per-sample white-noise pitch dither (MODE ENV+NOISE), capped at 0.08 semitone.
     * Scale it with pitch so it cannot reverse the chosen up/down direction. */
    direction=pitch>0.02f?1u:pitch<-0.02f?2u:0u;
    if(p[6]>=0.5f && p[6]<ENVPITCH_MODE_PEDAL && direction){
        float random,amount;
        s->noise^=s->noise<<13;s->noise^=s->noise>>17;s->noise^=s->noise<<5;
        random=(float)(s->noise>>8)*(1.0f/8388607.5f)-1.0f;
        amount=0.08f*frost_clampf(frost_absf(pitch)*0.5f,0.0f,1.0f);
        pitch+=random*amount;
    }
    pitch=frost_clampf(pitch,-12.0f,12.0f);
    /* The history and the pick-attack detector (the octave pedal's input stage). */
    onset=envpitch_ps_input(&s->in,h,x,1u,ENVPITCH_HOLD);
    /* A new direction starts the head at that direction's own distance. */
    if(direction && direction!=s->direction)
        frost_ps_jump(&s->head,direction==2u?ENVPITCH_DOWN_MIN:ENVPITCH_UP_START,64u);
    if(direction)s->direction=direction;
    active=direction!=0u;
    if(!active)pitch=0.0f;

    s->wet+=ENVPITCH_WET_STEP*((float)active-s->wet);
    if(!active && s->wet<0.001f){
        s->wet=0.0f;s->direction=0u;
        frost_ps_splicer_reset(&s->head,ENVPITCH_UP_START);
        return x;
    }
    down=s->direction==2u;
    ratio=active?envpitch_ratio(pitch):1.0f;
    envpitch_config(&c,ratio,down);
    /* Lowering: a new note (pick attack) starts again from the newest audio, as
     * the octave pedal's lower head; so does a head stuck at its far limit (a
     * note that swelled in from silence has no attack). Raising: a new note
     * rescans from the minimum jump. */
    if(down){
        if(!s->head.fade && ((onset && s->head.d>ENVPITCH_DOWN_MIN+32.0f) || s->head.d>=c.dmax))
            frost_ps_jump(&s->head,ENVPITCH_DOWN_MIN,48u);
    }else if(onset)s->head.best=0u;
    shifted=envpitch_ps_splice(&s->head,h,&c,down?!h->hold:1u);
    /* MIX (p[7]): 100 plays the shifted note only, as before; lower values keep the guitar under it. */
    return x+s->wet*frost_clampf(p[7]*0.01f,0.0f,1.0f)*(shifted-x);
}
#include "../../engine/overlay_far_off.h"
