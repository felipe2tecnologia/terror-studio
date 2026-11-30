#include "envelope_pitch.h"
#include "../common/filters.h"
#include "../../engine/hot_code.h"
#include "../../engine/overlay_far_on.h"

/* One head, linear interpolation and a short coarse window keep this smaller
 * than the two-head octave pedal. */
#define FROST_PS_PREFIX envpitch
/* unused: the template's input stage (with its onset tracker) is not called here; envpitch_write stands in for it. */
#define FROST_PS_FN FROST_HOT FROST_NOINLINE FROST_OVL(envpitch) static __attribute__((unused))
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

#define ENVPITCH_DMIN 64.0f
#define ENVPITCH_DMAX 1600.0f
#define ENVPITCH_JMIN 32u
#define ENVPITCH_JMAX 1400u
#define ENVPITCH_FADE 256u
#define ENVPITCH_START (ENVPITCH_DMIN+(float)ENVPITCH_FADE+536.0f)
#define ENVPITCH_WET_STEP 0.02f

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

/* Store the pitch input and its low-passed /8 analysis copy. The onset energy
 * tracker is intentionally omitted; it is not needed for this envelope pedal. */
FROST_HOT FROST_NOINLINE FROST_OVL(envpitch) static void envpitch_write(FrostEnvPitch *s,FrostPsHistory *h,float x)
{
    const float b0=0.31261277f,b1=0.62522554f,a1=-0.03440978f,a2=0.28486087f;
    float v=b0*x+s->aa[0];
    s->aa[0]=b1*x-a1*v+s->aa[1];
    s->aa[1]=b0*x-a2*v;
    h->pcm[h->pos]=frost_ps_q(v);
    s->lp[0]+=0.204f*(v-s->lp[0]);
    s->lp[1]+=0.204f*(s->lp[0]-s->lp[1]);
    h->acc+=s->lp[1];
    if((h->pos&(FROST_PS_DEC-1u))==FROST_PS_DEC-1u){
        h->dec[h->pos/FROST_PS_DEC]=frost_ps_q(h->acc*(1.0f/(float)FROST_PS_DEC));
        h->acc=0.0f;
    }
    h->pos=(h->pos+1u)&FROST_PS_MASK;
}

static inline __attribute__((always_inline)) void envpitch_config(FrostPsConfig *c,float ratio)
{
    c->ratio=ratio;c->dmin=ENVPITCH_DMIN;c->dmax=ENVPITCH_DMAX;
    c->jmin=ENVPITCH_JMIN;c->jmax=ENVPITCH_JMAX;c->good=0.97f;
    c->every=8u;c->phase=0u;c->refresh=0u;c->fade_min=64u;c->fade_max=ENVPITCH_FADE;
}

void frost_envpitch_reset(FrostEnvPitch *s)
{
    if(s->ring)frost_ps_zero(s->ring,sizeof(FrostPsHistory));
    s->aa[0]=s->aa[1]=s->lp[0]=s->lp[1]=0.0f;
    s->envelope=s->wet=0.0f;
    s->noise=0x6d2b79f5u;s->direction=0u;
    frost_ps_splicer_reset(&s->head,ENVPITCH_START);
}

FROST_HOT FROST_NOINLINE FROST_OVL(envpitch)
float frost_envpitch_sample(FrostEnvPitch *s,float x,const float *p)
{
    FrostPsHistory *h=(FrostPsHistory *)(void *)s->ring;
    FrostPsConfig c;
    float magnitude=frost_absf(x),coefficient,pitch,ratio,shifted;
    unsigned direction,active;
    coefficient=frost_time_ms(magnitude>s->envelope?p[3]:p[4]);
    s->envelope+=coefficient*(magnitude-s->envelope);
    pitch=envpitch_map(s->envelope,p);

    /* Optional per-sample white-noise pitch dither, capped at 0.08 semitone.
     * Scale it with pitch so it cannot reverse the chosen up/down direction. */
    direction=pitch>0.02f?1u:pitch<-0.02f?2u:0u;
    if(p[6]>=0.5f && direction){
        float random,amount;
        s->noise^=s->noise<<13;s->noise^=s->noise>>17;s->noise^=s->noise<<5;
        random=(float)(s->noise>>8)*(1.0f/8388607.5f)-1.0f;
        amount=0.08f*frost_clampf(frost_absf(pitch)*0.5f,0.0f,1.0f);
        pitch+=random*amount;
    }
    pitch=frost_clampf(pitch,-12.0f,12.0f);
    if(direction && s->direction && direction!=s->direction)
        frost_ps_jump(&s->head,ENVPITCH_START,64u);
    if(direction)s->direction=direction;
    active=direction!=0u;
    if(!active)pitch=0.0f;

    envpitch_write(s,h,x);
    s->wet+=ENVPITCH_WET_STEP*((float)active-s->wet);
    if(!active && s->wet<0.001f){
        s->wet=0.0f;s->direction=0u;
        frost_ps_splicer_reset(&s->head,ENVPITCH_START);
        return x;
    }
    ratio=active?envpitch_ratio(pitch):1.0f;
    envpitch_config(&c,ratio);
    shifted=envpitch_ps_splice(&s->head,h,&c,1u);
    /* MIX (p[7]): 100 plays the shifted note only, as before; lower values keep the guitar under it. */
    return x+s->wet*frost_clampf(p[7]*0.01f,0.0f,1.0f)*(shifted-x);
}
#include "../../engine/overlay_far_off.h"
